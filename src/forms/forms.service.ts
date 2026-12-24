import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from "@nestjs/common";
import { fileName } from "../common/fileName";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { randomUUID } from "node:crypto";
import { StorageService } from "../storage/storage.service";
import {
  FormSubmission,
  type FormSubmissionDocument,
  type SubmissionMeta,
} from "../schemas/form-submission.schema";
import { ContentRecord, type ContentRecordDocument } from "../schemas/content-record.schema";
import { Form, type FormDocument } from "../schemas/form.schema";
import { Counter, type CounterDocument } from "../schemas/setting.schema";
import { MailService } from "../mail/mail.service";
import { PublishService } from "../publish/publish.service";
import {
  SCHOOLS,
  isDisplay,
  type FieldDef,
  type FormDef,
  type InputDef,
  type L,
  type Option,
} from "./definitions";
import { renderNotification } from "./notify";
import { DEFAULT_SETTINGS } from "./templates";
import { withDefaults } from "./style";

/** How long one value may be: a line, or a passage. */
const MAX_LINE = 300;
const MAX_TEXT = 5000;
/** How many rows a table may carry. */
const MAX_ROWS = 40;
/** An uploaded file: 10 MB, and only what an abstract or a paper is written in. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
const FILE_TYPES: { ext: string; mime: string; magic: number[] }[] = [
  { ext: ".pdf", mime: "application/pdf", magic: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  { ext: ".docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", magic: [0x50, 0x4b, 0x03, 0x04] }, // a zip
  { ext: ".doc", mime: "application/msword", magic: [0xd0, 0xcf, 0x11, 0xe0] }, // OLE
];

export interface UploadedForm {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/** What the website passes on about the person answering. */
export interface ClientInfo {
  ip: string;
  agent: string;
  url: string;
}

/**
 * Submissions from one address, per form, inside the window. Generous for
 * a person — the office's own staff fill these in from one office network —
 * and a wall for a script.
 */
const PER_CLIENT = 8;
const WINDOW_MS = 10 * 60_000;

/**
 * The site's forms, as the website reads and answers them.
 *
 * Two kinds, answered the same way: the forms written in code
 * (definitions.ts — the clubs office's and the conferences'), and the forms
 * made in the admin (Forms → New form), kept in the `forms` collection.
 *
 * A form is answered only through the website's own server (see the
 * controller), which is why there is no captcha: a browser never reaches
 * this, and the site passes on the address it is answering for so the
 * limit below is per applicant rather than per website.
 */
@Injectable()
export class FormsService implements OnModuleInit {
  private readonly log = new Logger(FormsService.name);
  private recent = new Map<string, number[]>();

  constructor(
    @InjectModel(FormSubmission.name) private readonly submissions: Model<FormSubmissionDocument>,
    @InjectModel(ContentRecord.name) private readonly records: Model<ContentRecordDocument>,
    @InjectModel(Form.name) private readonly forms: Model<FormDocument>,
    @InjectModel(Counter.name) private readonly counters: Model<CounterDocument>,
    private readonly storage: StorageService,
    private readonly mail: MailService,
    private readonly publish: PublishService,
  ) {}

  onModuleInit() {
    // the limiter's memory is pruned as it goes; this only stops a burst of
    // one-off addresses from growing it without bound between requests
    setInterval(() => this.prune(Date.now()), WINDOW_MS).unref();
  }

  /**
   * The next number in a running count ("form", "submission"), never below
   * `atLeast` — so numbers brought over from elsewhere are not handed out
   * again.
   */
  async next(name: string, atLeast = 0): Promise<number> {
    if (atLeast > 0) {
      await this.counters
        .updateOne({ _id: name }, { $max: { seq: atLeast } }, { upsert: true })
        .catch(() => undefined);
    }
    const row = await this.counters
      .findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { upsert: true, new: true })
      .lean();
    return row?.seq ?? 1;
  }

  /* ------------------------------------------------------------ reading */

  /** Throws a 404 unless a form of this name takes answers at all. */
  async assertExists(id: string): Promise<void> {
    const found = await this.forms.exists({ key: id, status: "active" });
    if (!found) throw new NotFoundException(`No form called ${id}.`);
  }

  /**
   * A form as the website draws it — every form is the admin's now, the
   * site's own ones included — with its read-at-request-time options filled
   * in, only while it is active, and with `closed` set when its limit says
   * it takes no more answers.
   */
  async resolved(id: string): Promise<FormDef> {
    const doc = await this.forms.findOne({ key: id }).lean<Form>();
    if (!doc || doc.status !== "active") throw new NotFoundException(`No form called ${id}.`);
    return this.fillOptions(this.toDef(doc, await this.closedFor(doc, false)));
  }

  /** A form for the admin to read answers against, active or not. */
  async forAdmin(id: string): Promise<FormDef> {
    const doc = await this.forms.findOne({ key: id }).lean<Form>();
    if (!doc) throw new NotFoundException(`No form called ${id}.`);
    return this.fillOptions(this.toDef(doc, null));
  }

  toDef(doc: Form, closed: L | null): FormDef {
    const settings = { ...DEFAULT_SETTINGS, ...(doc.settings ?? {}) };
    const confirmation = { ...DEFAULT_SETTINGS.confirmation, ...(settings.confirmation ?? {}) };
    const s = settings.schedule;
    return {
      id: doc.key,
      title: doc.title,
      intro: doc.intro ?? { ka: "", en: "" },
      fields: doc.fields ?? [],
      submit: doc.submit,
      thanks: confirmation.message,
      editable: true,
      style: withDefaults(doc.style),
      footnote: doc.footnote ?? { ka: "", en: "" },
      confirmation: { type: confirmation.type, url: confirmation.url, after: confirmation.after },
      closed,
      schedule: s?.enabled
        ? {
            start: s.start,
            end: s.end,
            pending: pickMessage(s.pending, CLOSED_PENDING),
            expired: pickMessage(s.expired, CLOSED_EXPIRED),
          }
        : null,
    };
  }

  /**
   * Why a form takes no answers now, in its own words — or null. The
   * schedule is left to the browser when drawing (`withSchedule` false: the
   * page is cached, and a cached "not open yet" would outlive the opening);
   * an answer checks it here.
   */
  private async closedFor(doc: Form, withSchedule = true): Promise<L | null> {
    const settings = { ...DEFAULT_SETTINGS, ...(doc.settings ?? {}) };
    const now = Date.now();
    const s = settings.schedule;
    if (withSchedule && s?.enabled) {
      const start = s.start ? Date.parse(s.start) : NaN;
      const end = s.end ? Date.parse(s.end) : NaN;
      if (Number.isFinite(start) && now < start) return pickMessage(s.pending, CLOSED_PENDING);
      if (Number.isFinite(end) && now > end) return pickMessage(s.expired, CLOSED_EXPIRED);
    }
    const l = settings.limit;
    if (l?.enabled && l.max > 0) {
      const count = await this.submissions.countDocuments({ form: doc.key, status: { $nin: ["spam", "trash"] } });
      if (count >= l.max) return pickMessage(l.message, CLOSED_FULL);
    }
    return null;
  }

  async fillOptions(form: FormDef): Promise<FormDef> {
    const needsClubs = JSON.stringify(form.fields).includes('"optionsFrom":"clubs"');
    const clubs = needsClubs ? await this.clubOptions() : [];
    const fill = (field: InputDef): InputDef =>
      field.optionsFrom === "clubs"
        ? { ...field, options: clubs }
        : field.optionsFrom === "schools"
          ? { ...field, options: SCHOOLS }
          : field;
    return {
      ...form,
      fields: form.fields.map((field) =>
        field.kind === "group"
          ? { ...field, fields: field.fields.map(fill) }
          : field.kind === "rows"
            ? { ...field, columns: field.columns.map(fill) }
            : isDisplay(field)
              ? field
              : fill(field),
      ),
    };
  }

  /** The published clubs, by name, in the register's order. */
  private async clubOptions(): Promise<Option[]> {
    const rows = await this.records
      .find({ collectionName: "clubs", status: "published" }, { key: 1, data: 1, order: 1 })
      .sort({ order: 1 })
      .lean();
    return rows
      .map((row) => {
        const name = (row.data as { name?: { ka?: string; en?: string } } | null)?.name;
        return { value: row.key, label: { ka: name?.ka ?? row.key, en: name?.en || name?.ka || row.key } };
      })
      .filter((o) => o.label.ka.trim() !== "");
  }

  /* ------------------------------------------------------------ submit */

  /** Throws when this address has sent too many of this form lately. */
  limit(form: string, client: string): void {
    const now = Date.now();
    const key = `${form}|${client}`;
    const times = (this.recent.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
    if (times.length >= PER_CLIENT) {
      throw new BadRequestException("Too many submissions from here; try again in a few minutes.");
    }
    times.push(now);
    this.recent.set(key, times);
  }

  private prune(now: number): void {
    for (const [key, times] of this.recent) {
      if (times.every((t) => now - t >= WINDOW_MS)) this.recent.delete(key);
    }
  }

  /**
   * One file for a form's `file` field: an abstract, a paper.
   *
   * Taken only for a form that has such a field, only PDF or Word — the
   * extension, the type the browser gave, and the file's own first bytes
   * must all say so — and at most MAX_FILE_BYTES. It is stored under
   * `forms/<form>/<year>/<month>/<random>/<name>`, an address nobody can
   * guess, and the answer that follows carries that address (`value`).
   */
  async upload(id: string, file: UploadedForm | undefined): Promise<{ url: string; name: string; size: number }> {
    const form = await this.resolved(id);
    const takesFiles = form.fields.some((f) => f.kind === "file");
    if (!takesFiles) throw new BadRequestException("This form takes no files.");
    if (!file || !file.buffer?.length) throw new BadRequestException("No file was sent.");
    if (file.size > MAX_FILE_BYTES) throw new BadRequestException("too-large");
    const original = fileName(file.originalname);
    const lower = original.toLowerCase();
    const type = FILE_TYPES.find(
      (t) => lower.endsWith(t.ext) && t.magic.every((byte, i) => file.buffer[i] === byte),
    );
    if (!type) throw new BadRequestException("file-type");
    const safe =
      original
        .normalize("NFKD")
        .replace(/[^\w.\-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^[-.]+/, "")
        .slice(-80) || `file${type.ext}`;
    const now = new Date();
    const key = `forms/${id}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}/${safe}`;
    const url = await this.storage.put(key, file.buffer, type.mime);
    return { url, name: original, size: file.size };
  }

  async submit(id: string, input: unknown, locale: string, client: ClientInfo): Promise<{ ok: true }> {
    const form = await this.resolved(id);
    const doc = await this.forms.findOne({ key: id }).lean<Form>();
    const closed = doc ? await this.closedFor(doc) : null;
    if (closed) {
      throw new BadRequestException({ message: "closed", closed, errors: {} });
    }
    const errors: Record<string, string> = {};
    const data = this.clean(form.fields, input, errors, "", id);
    if (Object.keys(errors).length > 0) {
      throw new BadRequestException({ message: "Some answers need another look.", errors });
    }
    const serial = await this.next("submission");
    const meta: SubmissionMeta = { ip: client.ip, url: client.url, ...describeAgent(client.agent) };
    const row = await this.submissions.create({
      form: id,
      serial,
      data,
      locale: locale === "en" ? "en" : "ka",
      meta,
      text: searchText(data),
    });
    // the one that fills the form: pages showing it should now say it is full
    if (doc?.settings?.limit?.enabled && (await this.closedFor(doc, false))) {
      void this.publish.revalidate([PublishService.tagFor("forms")]);
    }
    // the answer is kept whatever the mail server does
    void this.notify(id, form, row.toObject() as FormSubmission & { _id: unknown }).catch((error: Error) =>
      this.log.warn(`notifications for ${id} failed: ${error.message}`),
    );
    return { ok: true };
  }

  /**
   * Sends the form's enabled email notifications for one answer — or, with
   * `only`, just those (the entry screen's "Resend"), enabled or not.
   */
  async notify(id: string, form: FormDef, row: FormSubmission & { _id: unknown }, only?: string[]): Promise<number> {
    const doc = await this.forms.findOne({ key: id }).lean<Form>();
    const notes = (doc?.notifications ?? []).filter((n) => (only ? only.includes(n.id) : n.enabled));
    let sent = 0;
    for (const note of notes) {
      const mail = renderNotification(note, form, row);
      if (!mail) continue;
      const result = await this.mail.send({ ...mail, source: `form:${id}` });
      if (result.ok) sent += 1;
    }
    return sent;
  }

  /**
   * The answer as the form's fields describe it, and nothing else: an
   * unknown key is dropped, every value is a trimmed string of bounded
   * length (a list of them for ticked boxes), a choice must be one of its
   * options. `errors` collects what is missing or malformed, keyed by the
   * field's path (`president.email`, `founders.2.name`), which is how the
   * website marks the input.
   */
  clean(
    fields: FieldDef[],
    input: unknown,
    errors: Record<string, string>,
    prefix = "",
    formId = "",
  ): Record<string, unknown> {
    const source = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const field of fields) {
      const path = `${prefix}${field.name}`;
      if (isDisplay(field)) continue;
      if (field.kind === "group") {
        out[field.name] = this.clean(field.fields, source[field.name], errors, `${path}.`, formId);
      } else if (field.kind === "rows") {
        const rows = Array.isArray(source[field.name]) ? (source[field.name] as unknown[]) : [];
        const kept = rows
          .slice(0, MAX_ROWS)
          // a row left wholly empty is a row the applicant did not use
          .filter((row) =>
            Object.values((row && typeof row === "object" ? row : {}) as Record<string, unknown>).some(
              (v) => typeof v === "string" && v.trim() !== "",
            ),
          );
        if (field.required && kept.length === 0) errors[path] = "required";
        out[field.name] = kept.map((row, i) => this.clean(field.columns, row, errors, `${path}.${i}.`, formId));
      } else if (field.kind === "checkbox") {
        const raw = source[field.name];
        const list = (Array.isArray(raw) ? raw : typeof raw === "string" && raw ? [raw] : []).map((v) => String(v));
        const ok = list.every((v) => field.options?.some((o) => o.value === v));
        if (!ok) errors[path] = "invalid";
        else if (field.required && list.length === 0) errors[path] = "required";
        out[field.name] = ok ? [...new Set(list)] : [];
      } else {
        const value = this.value(field, source[field.name], formId);
        if (value === null) {
          errors[path] = "invalid";
        } else if (value === "" && field.required) {
          errors[path] = "required";
        }
        out[field.name] = value ?? "";
      }
    }
    return out;
  }

  /** One value, cleaned; `null` when it is present but not acceptable. */
  private value(field: InputDef, raw: unknown, formId = ""): string | null {
    if (field.kind === "consent") {
      return raw === true || raw === "yes" || raw === "on" || raw === "true" ? "yes" : "";
    }
    if (raw === undefined || raw === null) return field.kind === "hidden" ? (field.default ?? "") : "";
    if (typeof raw !== "string" && typeof raw !== "number") return null;
    const text = String(raw).trim();
    if (text === "") return "";
    if (text.length > (field.kind === "textarea" ? MAX_TEXT : MAX_LINE)) return null;
    switch (field.kind) {
      case "email":
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? text : null;
      case "tel":
        return /^[+\d][\d\s()-]{4,24}$/.test(text) ? text : null;
      case "number":
        // exactly so many digits: a personal ID
        if (field.digits) return new RegExp(`^\\d{${field.digits}}$`).test(text) ? text : null;
        // a count, a personal number, a phone number typed into a number
        // field (the old site's forms did that): digits, perhaps a sign or
        // a decimal part
        return /^[+-]?\d[\d\s]{0,24}([.,]\d+)?$/.test(text) ? text : null;
      case "url":
        return /^https?:\/\/\S+$/i.test(text) ? text : null;
      case "date":
        return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
      case "time":
        return /^\d{1,2}:\d{2}$/.test(text) ? text : null;
      case "select":
      case "radio":
        // the page's own choices (a masterclass) are not known here
        if (field.optionsFrom === "page") return text;
        return field.options?.some((o) => o.value === text) ? text : null;
      case "file":
        // only a file this API stored for this form (`upload`) — never an
        // address someone typed
        return text.startsWith(this.storage.publicUrl(`forms/${formId}/`)) ? text : null;
      default:
        return text;
    }
  }
}

const CLOSED_PENDING: L = {
  ka: "ფორმა ჯერ არ არის გახსნილი.",
  en: "This form is not open yet.",
};
const CLOSED_EXPIRED: L = {
  ka: "ფორმა დახურულია.",
  en: "This form is closed.",
};
const CLOSED_FULL: L = {
  ka: "ადგილები შევსებულია — ფორმა აღარ იღებს განაცხადებს.",
  en: "This form has all the answers it can take.",
};

function pickMessage(given: L | undefined, fallback: L): L {
  return given && (given.ka?.trim() || given.en?.trim()) ? given : fallback;
}

/** Every value of an answer in one lower-case line, for searching. */
export function searchText(data: unknown): string {
  const parts: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") parts.push(v);
    else if (typeof v === "number") parts.push(String(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(data);
  return parts.join(" ").toLowerCase().slice(0, 20000);
}

/** The browser, system and kind of device a user-agent string names. */
export function describeAgent(agent: string): { browser: string; os: string; device: string } {
  const ua = agent || "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung Internet"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Chrome\/|CriOS/.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : ua
                ? "Other"
                : "";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /iPhone|iPad|iPod/.test(ua)
      ? "iOS"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : ua
              ? "Other"
              : "";
  const device = /iPad|Tablet/.test(ua) ? "Tablet" : /Mobi|iPhone|Android/.test(ua) ? "Mobile" : ua ? "Desktop" : "";
  return { browser, os, device };
}
