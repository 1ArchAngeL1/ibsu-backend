import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import type { AppConfig } from "../config/configuration";
import {
  EmailLog,
  type EmailLogDocument,
  Setting,
  type SettingDocument,
} from "../schemas/setting.schema";

/**
 * The connection the API sends email through — what Easy WP SMTP was on
 * the old site, and the same fields, in the same order.
 *
 * `password` is kept encrypted (AES-256-GCM, with a key derived from the
 * API's JWT secret), never sent back to the admin, and replaced only when a
 * new one is typed; the admin is told whether one is set, nothing more.
 * Rotating JWT_SECRET makes the stored password unreadable, which shows up
 * as a failed test email and is put right by typing it again.
 */
export interface SmtpSettings {
  /** "smtp" sends; "none" sends nothing (Easy WP SMTP's "Default (none)") */
  mailer: "smtp" | "none";
  /** which provider's card was picked; only fills in host and port */
  preset: string;
  host: string;
  port: number;
  encryption: "none" | "ssl" | "tls";
  auth: boolean;
  username: string;
  fromEmail: string;
  fromName: string;
  /** use fromEmail even where a form's notification names another */
  forceFromEmail: boolean;
  /** use fromName even where a form's notification names another */
  forceFromName: boolean;
}

export interface SmtpView extends SmtpSettings {
  hasPassword: boolean;
  updatedBy: string;
  updatedAt: string | null;
}

export interface OutgoingMail {
  to: string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  bcc?: string[];
  fromName?: string;
  fromEmail?: string;
  /** what is sending it, for the log: "test", "form:28" */
  source: string;
}

const DEFAULTS: SmtpSettings = {
  mailer: "none",
  preset: "smtp",
  host: "",
  port: 587,
  encryption: "tls",
  auth: true,
  username: "",
  fromEmail: "",
  fromName: "",
  forceFromEmail: true,
  forceFromName: false,
};

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
export const isEmail = (value: string) => EMAIL.test(value.trim());

/** "a@x.ge, b@y.ge; c@z.ge" → the addresses in it that are addresses */
export function addresses(value: string): string[] {
  return value
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => isEmail(s));
}

@Injectable()
export class MailService {
  private readonly log = new Logger(MailService.name);
  private readonly key: Buffer;

  constructor(
    @InjectModel(Setting.name) private readonly settings: Model<SettingDocument>,
    @InjectModel(EmailLog.name) private readonly emailLog: Model<EmailLogDocument>,
    config: ConfigService<{ app: AppConfig }, true>,
  ) {
    const secret = config.get("app", { infer: true }).jwt.secret;
    this.key = createHash("sha256").update(`ibsu-settings:smtp:${secret}`).digest();
  }

  /* ---------------------------------------------------------- settings */

  private async raw(): Promise<{ value: SmtpSettings & { password?: string }; updatedBy: string; updatedAt: Date | null }> {
    const row = await this.settings.findOne({ key: "smtp" }).lean<{ value?: Record<string, unknown>; updatedBy?: string; updatedAt?: Date }>();
    return {
      value: { ...DEFAULTS, ...((row?.value ?? {}) as Partial<SmtpSettings>) } as SmtpSettings & { password?: string },
      updatedBy: row?.updatedBy ?? "",
      updatedAt: row?.updatedAt ?? null,
    };
  }

  async view(): Promise<SmtpView> {
    const { value, updatedBy, updatedAt } = await this.raw();
    const { password, ...rest } = value;
    return {
      ...rest,
      hasPassword: Boolean(password),
      updatedBy,
      updatedAt: updatedAt ? new Date(updatedAt).toISOString() : null,
    };
  }

  /**
   * Saves the connection. `password` is replaced only when a new one is
   * given; `clearPassword` removes it (a server that needs no login).
   */
  async save(
    input: Partial<SmtpSettings> & { password?: string; clearPassword?: boolean },
    by: string,
  ): Promise<SmtpView> {
    const { value } = await this.raw();
    const next: SmtpSettings & { password?: string } = {
      mailer: input.mailer === "smtp" ? "smtp" : input.mailer === "none" ? "none" : value.mailer,
      preset: typeof input.preset === "string" ? input.preset.slice(0, 40) : value.preset,
      host: typeof input.host === "string" ? input.host.trim().slice(0, 200) : value.host,
      port: Number.isInteger(Number(input.port)) && Number(input.port) > 0 && Number(input.port) < 65536 ? Number(input.port) : value.port,
      encryption: input.encryption === "none" || input.encryption === "ssl" || input.encryption === "tls" ? input.encryption : value.encryption,
      auth: typeof input.auth === "boolean" ? input.auth : value.auth,
      username: typeof input.username === "string" ? input.username.trim().slice(0, 200) : value.username,
      fromEmail: typeof input.fromEmail === "string" ? input.fromEmail.trim().slice(0, 200) : value.fromEmail,
      fromName: typeof input.fromName === "string" ? input.fromName.trim().slice(0, 200) : value.fromName,
      forceFromEmail: typeof input.forceFromEmail === "boolean" ? input.forceFromEmail : value.forceFromEmail,
      forceFromName: typeof input.forceFromName === "boolean" ? input.forceFromName : value.forceFromName,
      password: value.password,
    };
    if (next.fromEmail && !isEmail(next.fromEmail)) {
      throw new BadRequestException("The From Email Address is not an email address.");
    }
    if (next.mailer === "smtp" && !next.host) {
      throw new BadRequestException("Fill in the SMTP Host, or choose Default (none).");
    }
    if (input.clearPassword) next.password = undefined;
    else if (typeof input.password === "string" && input.password !== "") next.password = this.seal(input.password);

    await this.settings.updateOne(
      { key: "smtp" },
      { $set: { value: next, updatedBy: by } },
      { upsert: true },
    );
    return this.view();
  }

  private seal(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return `v1:${iv.toString("base64")}:${cipher.getAuthTag().toString("base64")}:${data.toString("base64")}`;
  }

  private open(sealed: string | undefined): string {
    if (!sealed) return "";
    const [version, iv, tag, data] = sealed.split(":");
    if (version !== "v1" || !iv || !tag || !data) return "";
    try {
      const decipher = createDecipheriv("aes-256-gcm", this.key, Buffer.from(iv, "base64"));
      decipher.setAuthTag(Buffer.from(tag, "base64"));
      return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
    } catch {
      this.log.warn("the stored SMTP password cannot be read (was JWT_SECRET changed?)");
      return "";
    }
  }

  /* -------------------------------------------------------------- send */

  /**
   * Sends one email, and writes down that it did (or why it did not). Never
   * throws: a form's answer is kept whether or not its email goes out.
   */
  async send(mail: OutgoingMail): Promise<{ ok: boolean; error?: string }> {
    const to = mail.to.filter(isEmail);
    const record = (status: "sent" | "failed" | "skipped", error = "") =>
      this.emailLog
        .create({ to, subject: mail.subject.slice(0, 300), status, error: error.slice(0, 1000), source: mail.source })
        .catch(() => undefined);

    if (to.length === 0) {
      await record("skipped", "No address to send to.");
      return { ok: false, error: "No address to send to." };
    }
    const { value } = await this.raw();
    if (value.mailer !== "smtp" || !value.host) {
      await record("skipped", "Email is off: no SMTP connection is set up (Email → Settings).");
      return { ok: false, error: "Email is off: no SMTP connection is set up." };
    }
    const fromEmail = (value.forceFromEmail || !mail.fromEmail ? value.fromEmail : mail.fromEmail) || value.username;
    const fromName = value.forceFromName || !mail.fromName ? value.fromName : mail.fromName;
    try {
      const transport = nodemailer.createTransport({
        host: value.host,
        port: value.port,
        secure: value.encryption === "ssl",
        requireTLS: value.encryption === "tls",
        ignoreTLS: value.encryption === "none",
        auth: value.auth ? { user: value.username, pass: this.open(value.password) } : undefined,
        connectionTimeout: 15_000,
        greetingTimeout: 15_000,
        socketTimeout: 30_000,
      });
      await transport.sendMail({
        from: fromName ? { name: fromName, address: fromEmail } : fromEmail,
        to,
        bcc: mail.bcc?.filter(isEmail),
        replyTo: mail.replyTo && isEmail(mail.replyTo) ? mail.replyTo : undefined,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      });
      transport.close();
      await record("sent");
      return { ok: true };
    } catch (error) {
      const message = (error as Error).message || "The server refused the message.";
      this.log.warn(`email to ${to.join(", ")} failed: ${message}`);
      await record("failed", message);
      return { ok: false, error: message };
    }
  }

  /** Easy WP SMTP's "Send a Test". */
  async test(to: string, html: boolean): Promise<{ ok: boolean; error?: string }> {
    if (!isEmail(to)) throw new BadRequestException("Send To is not an email address.");
    const when = new Date().toISOString().replace("T", " ").slice(0, 16);
    const text = `This is a test email from the IBSU website, sent ${when} UTC.\n\nIf it arrived, the SMTP settings work: form notifications will be delivered.`;
    return this.send({
      to: [to],
      subject: "IBSU website: test email",
      text,
      html: html
        ? `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#1b2533"><h2 style="color:#002147;margin:0 0 12px">It works.</h2><p>This is a test email from the IBSU website, sent ${when} UTC.</p><p>If it arrived, the SMTP settings work: form notifications will be delivered.</p></div>`
        : text.replace(/\n/g, "<br>"),
      source: "test",
    });
  }

  async logPage(skip: number, limit: number, status?: string) {
    const filter: { status?: "sent" | "failed" | "skipped" } =
      status === "sent" || status === "failed" || status === "skipped" ? { status } : {};
    const [rows, total, failed] = await Promise.all([
      this.emailLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(Math.min(limit, 200)).lean(),
      this.emailLog.countDocuments(filter),
      this.emailLog.countDocuments({ status: "failed" }),
    ]);
    return {
      total,
      failed,
      rows: rows.map((r) => ({
        id: String(r._id),
        to: r.to,
        subject: r.subject,
        status: r.status,
        error: r.error,
        source: r.source,
        createdAt: r.createdAt,
      })),
    };
  }

  async clearLog() {
    await this.emailLog.deleteMany({});
    return { ok: true };
  }
}
