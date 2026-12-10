import {
  BadRequestException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { randomUUID } from "node:crypto";
import { StorageService } from "../storage/storage.service";
import {
  FormSubmission,
  type FormSubmissionDocument,
  type SubmissionStatus,
} from "../schemas/form-submission.schema";
import { ContentRecord, type ContentRecordDocument } from "../schemas/content-record.schema";
import {
  FORMS,
  SCHOOLS,
  type FieldDef,
  type FormDef,
  type InputDef,
  type Option,
} from "./definitions";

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

/**
 * Submissions from one address, per form, inside the window. Generous for
 * a person — the office's own staff fill these in from one office network —
 * and a wall for a script.
 */
const PER_CLIENT = 8;
const WINDOW_MS = 10 * 60_000;

/**
 * The site's application forms: what each one asks, and what was sent.
 *
 * A form is answered only through the website's own server (see the
 * controller), which is why there is no captcha: a browser never reaches
 * this, and the site passes on the address it is answering for so the
 * limit below is per applicant rather than per website.
 */
@Injectable()
export class FormsService implements OnModuleInit {
  private recent = new Map<string, number[]>();

  constructor(
    @InjectModel(FormSubmission.name) private readonly submissions: Model<FormSubmissionDocument>,
    @InjectModel(ContentRecord.name) private readonly records: Model<ContentRecordDocument>,
    private readonly storage: StorageService,
  ) {}

  onModuleInit() {
    // the limiter's memory is pruned as it goes; this only stops a burst of
    // one-off addresses from growing it without bound between requests
    setInterval(() => this.prune(Date.now()), WINDOW_MS).unref();
  }

  definition(id: string): FormDef {
    const form = FORMS.find((f) => f.id === id);
    if (!form) throw new NotFoundException(`No form called ${id}.`);
    return form;
  }

  /** A form with its read-at-request-time options filled in. */
  async resolved(id: string): Promise<FormDef> {
    const form = this.definition(id);
    const clubs = await this.clubOptions();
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
    const form = this.definition(id);
    const takesFiles = form.fields.some((f) => f.kind === "file");
    if (!takesFiles) throw new BadRequestException("This form takes no files.");
    if (!file || !file.buffer?.length) throw new BadRequestException("No file was sent.");
    if (file.size > MAX_FILE_BYTES) throw new BadRequestException("too-large");
    const lower = file.originalname.toLowerCase();
    const type = FILE_TYPES.find(
      (t) => lower.endsWith(t.ext) && t.magic.every((byte, i) => file.buffer[i] === byte),
    );
    if (!type) throw new BadRequestException("file-type");
    const safe =
      file.originalname
        .normalize("NFKD")
        .replace(/[^\w.\-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^[-.]+/, "")
        .slice(-80) || `file${type.ext}`;
    const now = new Date();
    const key = `forms/${id}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}/${safe}`;
    const url = await this.storage.put(key, file.buffer, type.mime);
    return { url, name: file.originalname, size: file.size };
  }

  async submit(id: string, input: unknown, locale: string): Promise<{ ok: true }> {
    const form = await this.resolved(id);
    const errors: Record<string, string> = {};
    const data = this.clean(form.fields, input, errors, "", id);
    if (Object.keys(errors).length > 0) {
      throw new BadRequestException({ message: "Some answers need another look.", errors });
    }
    await this.submissions.create({ form: id, data, locale: locale === "en" ? "en" : "ka" });
    return { ok: true };
  }

  /**
   * The answer as the form's fields describe it, and nothing else: an
   * unknown key is dropped, every value is a trimmed string of bounded
   * length, a choice must be one of its options. `errors` collects what is
   * missing or malformed, keyed by the field's path (`president.email`,
   * `founders.2.name`), which is how the website marks the input.
   */
  private clean(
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
    if (raw === undefined || raw === null) return "";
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
        return /^\d{1,6}$/.test(text) ? text : null;
      case "date":
        return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
      case "time":
        return /^\d{1,2}:\d{2}$/.test(text) ? text : null;
      case "select":
      case "radio":
        return field.options?.some((o) => o.value === text) ? text : null;
      case "file":
        // only a file this API stored for this form (`upload`) — never an
        // address someone typed
        return text.startsWith(this.storage.publicUrl(`forms/${formId}/`)) ? text : null;
      default:
        return text;
    }
  }

  /* ------------------------------------------------------------- admin */

  /** Every form, with how many answers wait unread. */
  async overview() {
    const counts = await this.submissions.aggregate<{ _id: { form: string; status: string }; n: number }>([
      { $group: { _id: { form: "$form", status: "$status" }, n: { $sum: 1 } } },
    ]);
    const count = (form: string, status: string) =>
      counts.find((c) => c._id.form === form && c._id.status === status)?.n ?? 0;
    return FORMS.map((f) => ({
      id: f.id,
      title: f.title,
      new: count(f.id, "new"),
      read: count(f.id, "read"),
      archived: count(f.id, "archived"),
    }));
  }

  async list(form: string, status: SubmissionStatus | undefined, skip: number, limit: number) {
    const filter: Record<string, unknown> = { form };
    filter.status = status ?? { $ne: "archived" };
    const [rows, total] = await Promise.all([
      this.submissions
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Math.min(limit, 200))
        .lean(),
      this.submissions.countDocuments(filter),
    ]);
    return {
      form: await this.resolved(form),
      total,
      rows: rows.map((r) => ({
        id: String(r._id),
        data: r.data,
        locale: r.locale,
        status: r.status,
        createdAt: r.createdAt,
      })),
    };
  }

  async setStatus(id: string, status: SubmissionStatus) {
    const row = await this.submissions.findByIdAndUpdate(id, { status }, { new: true }).lean();
    if (!row) throw new NotFoundException("No such submission.");
    return { ok: true };
  }

  async remove(id: string) {
    const row = await this.submissions.findByIdAndDelete(id).lean();
    if (!row) throw new NotFoundException("No such submission.");
    return { ok: true };
  }
}
