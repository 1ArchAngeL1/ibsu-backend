import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { isValidObjectId, type Model } from "mongoose";
import { randomUUID } from "node:crypto";
import {
  FormSubmission,
  type FormSubmissionDocument,
  type SubmissionStatus,
} from "../schemas/form-submission.schema";
import { ContentRecord, type ContentRecordDocument } from "../schemas/content-record.schema";
import {
  Form,
  type FormDocument,
  type FormNotification,
  type FormSettings,
  type FormStatus,
} from "../schemas/form.schema";
import { PublishService } from "../publish/publish.service";
import {
  INPUT_KINDS,
  type FieldDef,
  type FormDef,
  type InputDef,
  type L,
  type Option,
  type Width,
} from "./definitions";
import { FormsService, searchText } from "./forms.service";
import { SMART_CODES } from "./notify";
import { DEFAULT_SETTINGS, TEMPLATES, adminNotification } from "./templates";
import { SEED_FORMS, SYSTEM_PAGES } from "./seeds";
import { cleanStyle, withDefaults } from "./style";

const WIDTHS: Width[] = ["full", "half", "third", "twoThirds"];
const ENTRY_ACTIONS = ["read", "unread", "favorite", "unfavorite", "spam", "trash", "restore"] as const;
export type EntryAction = (typeof ENTRY_ACTIONS)[number];
export const isEntryAction = (v: unknown): v is EntryAction => ENTRY_ACTIONS.includes(v as EntryAction);

/** Which tab of Entries: everything kept, one status, or the starred. */
export type EntryTab = "all" | "new" | "read" | "favorites" | "spam" | "trash";

export interface EntryQuery {
  form?: string;
  tab?: EntryTab;
  search?: string;
  /** YYYY-MM-DD, inclusive */
  from?: string;
  to?: string;
  skip?: number;
  limit?: number;
}

/**
 * Forms, as the admin keeps them: the list, the editor, the settings, and
 * every answer — the old site's Fluent Forms screens, rebuilt.
 */
@Injectable()
export class FormsAdminService implements OnModuleInit {
  private readonly log = new Logger(FormsAdminService.name);

  constructor(
    @InjectModel(Form.name) private readonly forms: Model<FormDocument>,
    @InjectModel(FormSubmission.name) private readonly submissions: Model<FormSubmissionDocument>,
    @InjectModel(ContentRecord.name) private readonly records: Model<ContentRecordDocument>,
    private readonly site: FormsService,
    private readonly publish: PublishService,
  ) {}

  async onModuleInit() {
    try {
      await this.ensureForms();
      await this.migrateSubmissions();
    } catch (error) {
      this.log.error(`forms start-up: ${(error as Error).message}`);
    }
  }

  /**
   * Every form the website draws is in the collection (seeds.ts): written
   * once from its seed, then the admin's. A record left by the first version
   * of this (21.12 morning) — `builtin`, with its fields still in code — is
   * turned into a full one, its emails and confirmation kept.
   */
  private async ensureForms() {
    for (const seed of SEED_FORMS) {
      const doc = await this.forms.findOne({ key: seed.id }).lean<Form>();
      const confirmation = {
        ...DEFAULT_SETTINGS.confirmation,
        message: seed.thanks,
        ...(seed.confirmation ?? {}),
      };
      if (!doc) {
        await this.forms.create({
          key: seed.id,
          number: await this.nextNumber(),
          builtin: false,
          system: true,
          title: seed.title,
          intro: seed.intro ?? { ka: "", en: "" },
          status: "active",
          fields: seed.fields,
          submit: seed.submit,
          settings: { ...DEFAULT_SETTINGS, confirmation },
          notifications: [],
          style: withDefaults(seed.style),
          footnote: seed.footnote ?? { ka: "", en: "" },
          updatedBy: "",
        });
        this.log.log(`form ${seed.id} written from its seed`);
      } else if (doc.builtin || !doc.system) {
        const settings = mergeSettings(doc.settings);
        await this.forms.updateOne(
          { key: seed.id },
          {
            $set: {
              builtin: false,
              system: true,
              number: doc.number ?? (await this.nextNumber()),
              ...(doc.builtin
                ? {
                    fields: seed.fields,
                    intro: seed.intro ?? doc.intro ?? { ka: "", en: "" },
                    style: withDefaults(seed.style),
                    footnote: seed.footnote ?? { ka: "", en: "" },
                    settings: { ...settings, confirmation: { ...settings.confirmation, ...(seed.confirmation ?? {}) } },
                  }
                : {}),
            },
          },
          { timestamps: false },
        );
      }
    }
  }

  /**
   * Answers from before 21.12 had no number, no search line, and could be
   * "archived" — a status the entries screens no longer have; they were
   * read, so read is what they become.
   */
  private async migrateSubmissions() {
    await this.submissions.updateMany({ status: "archived" as SubmissionStatus }, { $set: { status: "read" } });
    const missing = await this.submissions
      .find({ serial: { $exists: false } }, { data: 1, createdAt: 1 })
      .sort({ createdAt: 1 })
      .lean();
    for (const row of missing) {
      const serial = await this.site.next("submission");
      await this.submissions.updateOne({ _id: row._id }, { $set: { serial, text: searchText(row.data) } });
    }
    if (missing.length) this.log.log(`numbered ${missing.length} earlier answers`);
  }

  /* ------------------------------------------------------------- forms */

  /** The page builder's pages that hold a form block, by the form's key. */
  private async usage(): Promise<Map<string, string[]>> {
    const pages = await this.records
      .find({ collectionName: "sitePages" }, { key: 1, data: 1, draft: 1 })
      .lean();
    const map = new Map<string, string[]>();
    for (const page of pages) {
      const route = String((page.data as { route?: string } | null)?.route ?? (page.draft as { route?: string } | null)?.route ?? page.key);
      const found = new Set<string>();
      for (const source of [page.data, page.draft]) {
        const sections = (source as { sections?: { kind?: string; form?: string }[] } | null)?.sections ?? [];
        for (const s of sections) if (s?.kind === "form" && s.form) found.add(String(s.form));
      }
      for (const key of found) map.set(key, [...(map.get(key) ?? []), route]);
    }
    return map;
  }

  async overview() {
    const [docs, counts, usage] = await Promise.all([
      this.forms.find({}, { fields: 0, notifications: 0, settings: 0 }).lean<Form[]>(),
      this.submissions.aggregate<{ _id: { form: string; status: string }; n: number }>([
        { $group: { _id: { form: "$form", status: "$status" }, n: { $sum: 1 } } },
      ]),
      this.usage(),
    ]);
    const count = (form: string, statuses: string[]) =>
      counts.filter((c) => c._id.form === form && statuses.includes(c._id.status)).reduce((a, c) => a + c.n, 0);
    const rows = docs.map((d) => ({
      key: d.key,
      number: d.number,
      builtin: d.builtin,
      system: Boolean(d.system),
      title: d.title,
      status: d.status,
      entries: count(d.key, ["new", "read"]),
      unread: count(d.key, ["new"]),
      updatedAt: d.updatedAt ?? d.createdAt ?? null,
      where: [...new Set([...(SYSTEM_PAGES.get(d.key) ?? []), ...(usage.get(d.key) ?? [])])],
    }));
    // newest first, as Fluent Forms listed them
    return rows.sort((a, b) => (b.number ?? 0) - (a.number ?? 0) || a.key.localeCompare(b.key));
  }

  async unread() {
    return { unread: await this.submissions.countDocuments({ status: "new" }) };
  }

  templates() {
    return TEMPLATES.map(({ id, title, help, form }) => ({ id, title, help, fields: form.fields.length }));
  }

  async forEdit(key: string) {
    const doc = await this.forms.findOne({ key }).lean<Form>();
    if (!doc) throw new NotFoundException(`No form called ${key}.`);
    const fields = doc.fields ?? [];
    const [entries, usage] = await Promise.all([
      this.submissions.countDocuments({ form: key, status: { $in: ["new", "read"] } }),
      this.usage(),
    ]);
    return {
      key: doc.key,
      number: doc.number,
      builtin: doc.builtin,
      system: Boolean(doc.system),
      title: doc.title,
      intro: doc.intro ?? { ka: "", en: "" },
      style: withDefaults(doc.style),
      footnote: doc.footnote ?? { ka: "", en: "" },
      status: doc.status,
      fields,
      submit: doc.submit,
      settings: mergeSettings(doc.settings),
      notifications: doc.notifications ?? [],
      updatedAt: doc.updatedAt ?? null,
      updatedBy: doc.updatedBy ?? "",
      entries,
      where: [...new Set([...(SYSTEM_PAGES.get(key) ?? []), ...(usage.get(key) ?? [])])],
      smartCodes: SMART_CODES,
    };
  }

  private async nextNumber(): Promise<number> {
    const top = await this.forms.findOne({ number: { $ne: null } }, { number: 1 }).sort({ number: -1 }).lean<Form>();
    return this.site.next("form", top?.number ?? 0);
  }

  async create(input: { template?: string; title?: string }, by: string) {
    const template = TEMPLATES.find((t) => t.id === input.template) ?? TEMPLATES[0];
    const number = await this.nextNumber();
    const title = typeof input.title === "string" && input.title.trim() ? { ka: input.title.trim().slice(0, 200), en: "" } : template.form.title;
    await this.forms.create({
      key: String(number),
      number,
      builtin: false,
      title,
      intro: { ka: "", en: "" },
      status: "active",
      fields: template.form.fields,
      submit: { ka: "გაგზავნა", en: "Submit" },
      settings: DEFAULT_SETTINGS,
      notifications: [adminNotification()],
      updatedBy: by,
    });
    return { key: String(number) };
  }

  async update(key: string, body: Record<string, unknown>, by: string) {
    const doc = await this.forms.findOne({ key }).lean<Form>();
    if (!doc) throw new NotFoundException(`No form called ${key}.`);
    const set: Record<string, unknown> = { updatedBy: by };
    if (body.settings !== undefined) set.settings = cleanSettings(body.settings);
    if (body.notifications !== undefined) set.notifications = cleanNotifications(body.notifications);
    if (body.status === "active" || body.status === "inactive") set.status = body.status;
    if (!doc.builtin) {
      if (body.title !== undefined) {
        const title = cleanL(body.title, 200);
        if (!title.ka.trim() && !title.en.trim()) throw new BadRequestException("The form needs a title.");
        set.title = title;
      }
      if (body.intro !== undefined) set.intro = cleanL(body.intro, 2000);
      if (body.submit !== undefined) set.submit = cleanL(body.submit, 80);
      if (body.fields !== undefined) set.fields = cleanFields(body.fields);
      if (body.style !== undefined) set.style = cleanStyle(body.style);
      if (body.footnote !== undefined) set.footnote = cleanL(body.footnote, 2000);
    }
    await this.forms.updateOne({ key }, { $set: set });
    void this.publish.revalidate([PublishService.tagFor("forms"), PublishService.tagFor("clubs")]);
    return this.forEdit(key);
  }

  async setStatus(key: string, status: FormStatus) {
    const res = await this.forms.updateOne({ key, builtin: false }, { $set: { status } });
    if (res.matchedCount === 0) throw new NotFoundException(`No form called ${key}.`);
    void this.publish.revalidate([PublishService.tagFor("forms"), PublishService.tagFor("clubs")]);
    return { ok: true };
  }

  async duplicate(key: string, by: string) {
    const doc = await this.forms.findOne({ key, builtin: false }).lean<Form>();
    if (!doc) throw new NotFoundException(`No form called ${key}.`);
    const number = await this.nextNumber();
    await this.forms.create({
      key: String(number),
      number,
      builtin: false,
      title: { ka: doc.title.ka ? `${doc.title.ka} (ასლი)` : "", en: doc.title.en ? `${doc.title.en} (copy)` : "" },
      intro: doc.intro,
      status: "inactive",
      fields: doc.fields,
      submit: doc.submit,
      settings: doc.settings,
      notifications: (doc.notifications ?? []).map((n) => ({ ...n, id: randomUUID() })),
      style: doc.style,
      footnote: doc.footnote,
      // a copy is placed nowhere yet, so it is an ordinary form
      system: false,
      updatedBy: by,
    });
    return { key: String(number) };
  }

  /** Deletes a form made here, and every answer it has had. */
  async remove(key: string) {
    const doc = await this.forms.findOne({ key, builtin: false }).lean<Form>();
    if (!doc) throw new NotFoundException(`No form called ${key}.`);
    if (doc.system) {
      throw new BadRequestException("A page of the site is built around this form, so it cannot be deleted — switch it off instead.");
    }
    const { deletedCount } = await this.submissions.deleteMany({ form: key });
    await this.forms.deleteOne({ key });
    void this.publish.revalidate([PublishService.tagFor("forms")]);
    return { ok: true, entries: deletedCount };
  }

  /* ----------------------------------------------------------- entries */

  private filter(q: EntryQuery, tab: EntryTab | undefined = q.tab): Record<string, unknown> {
    const f: Record<string, unknown> = {};
    if (q.form) f.form = q.form;
    switch (tab) {
      case "new":
      case "read":
      case "spam":
      case "trash":
        f.status = tab;
        break;
      case "favorites":
        f.favorite = true;
        f.status = { $in: ["new", "read"] };
        break;
      default:
        f.status = { $in: ["new", "read"] };
    }
    const range: Record<string, Date> = {};
    if (q.from && /^\d{4}-\d{2}-\d{2}$/.test(q.from)) range.$gte = new Date(`${q.from}T00:00:00+04:00`);
    if (q.to && /^\d{4}-\d{2}-\d{2}$/.test(q.to)) range.$lte = new Date(`${q.to}T23:59:59.999+04:00`);
    if (Object.keys(range).length) f.createdAt = range;
    const search = (q.search ?? "").trim().toLowerCase();
    if (search) {
      const serial = /^#?(\d+)$/.exec(search);
      const text = { text: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") } };
      Object.assign(f, serial ? { $or: [text, { serial: Number(serial[1]) }] } : text);
    }
    return f;
  }

  async entries(q: EntryQuery) {
    const limit = Math.min(Math.max(q.limit ?? 50, 1), 10_000);
    const filter = this.filter(q);
    const [rows, total, tabs, titles] = await Promise.all([
      this.submissions
        .find(filter, { notes: 0 })
        .sort({ createdAt: -1 })
        .skip(Math.max(q.skip ?? 0, 0))
        .limit(limit)
        .lean(),
      this.submissions.countDocuments(filter),
      this.tabCounts(q),
      this.titles(),
    ]);
    return {
      total,
      tabs,
      form: q.form ? await this.site.forAdmin(q.form).catch(() => null) : null,
      rows: rows.map((r) => ({
        id: String(r._id),
        serial: r.serial ?? null,
        form: r.form,
        formTitle: titles.get(r.form) ?? null,
        data: r.data,
        locale: r.locale,
        status: r.status,
        favorite: Boolean(r.favorite),
        browser: r.meta?.browser ?? "",
        device: r.meta?.device ?? "",
        createdAt: r.createdAt,
      })),
    };
  }

  private async tabCounts(q: EntryQuery): Promise<Record<EntryTab, number>> {
    const tabs: EntryTab[] = ["all", "new", "read", "favorites", "spam", "trash"];
    const counts = await Promise.all(tabs.map((t) => this.submissions.countDocuments(this.filter(q, t))));
    return Object.fromEntries(tabs.map((t, i) => [t, counts[i]])) as Record<EntryTab, number>;
  }

  private async titles(): Promise<Map<string, { title: L; number: number | null }>> {
    const docs = await this.forms.find({}, { key: 1, title: 1, number: 1 }).lean<Form[]>();
    return new Map(docs.map((d) => [d.key, { title: d.title, number: d.number }]));
  }

  /** Entries' chart and the three figures above it, by day in Tbilisi. */
  async stats(q: EntryQuery) {
    const base = this.filter({ ...q, tab: "all", search: "" });
    const [days, unread, total] = await Promise.all([
      this.submissions.aggregate<{ _id: string; n: number }>([
        { $match: base },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Tbilisi" } }, n: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      this.submissions.countDocuments({ ...base, status: "new" }),
      this.submissions.countDocuments(base),
    ]);
    return { total, unread, read: total - unread, days: days.map((d) => ({ date: d._id, count: d.n })) };
  }

  async entry(sid: string, markRead: boolean) {
    if (!isValidObjectId(sid)) throw new NotFoundException("No such entry.");
    const row = await this.submissions.findById(sid).lean();
    if (!row) throw new NotFoundException("No such entry.");
    if (markRead && row.status === "new") {
      await this.submissions.updateOne({ _id: row._id }, { $set: { status: "read" } });
      row.status = "read";
    }
    const scope = { form: row.form, status: { $in: ["new", "read"] as SubmissionStatus[] } };
    const [newer, older, doc] = await Promise.all([
      this.submissions.findOne({ ...scope, createdAt: { $gt: row.createdAt } }, { _id: 1 }).sort({ createdAt: 1 }).lean(),
      this.submissions.findOne({ ...scope, createdAt: { $lt: row.createdAt } }, { _id: 1 }).sort({ createdAt: -1 }).lean(),
      this.forms.findOne({ key: row.form }, { notifications: 1, title: 1, number: 1, builtin: 1 }).lean<Form>(),
    ]);
    const form: FormDef | null = await this.site.forAdmin(row.form).catch(() => null);
    return {
      entry: {
        id: String(row._id),
        serial: row.serial ?? null,
        form: row.form,
        data: row.data,
        locale: row.locale,
        status: row.status,
        favorite: Boolean(row.favorite),
        meta: row.meta ?? null,
        notes: (row.notes ?? []).map((n) => ({ ...n, at: n.at })),
        createdAt: row.createdAt,
      },
      form,
      formInfo: doc ? { key: doc.key ?? row.form, title: doc.title, number: doc.number, builtin: doc.builtin } : null,
      notifications: (doc?.notifications ?? []).map((n) => ({ id: n.id, name: n.name, enabled: n.enabled })),
      newer: newer ? String(newer._id) : null,
      older: older ? String(older._id) : null,
    };
  }

  async bulk(ids: string[], action: EntryAction) {
    const valid = ids.filter((id) => isValidObjectId(id)).slice(0, 1000);
    if (!valid.length) return { ok: true, changed: 0 };
    const set: Record<string, unknown> =
      action === "read" || action === "restore"
        ? { status: "read" }
        : action === "unread"
          ? { status: "new" }
          : action === "favorite"
            ? { favorite: true }
            : action === "unfavorite"
              ? { favorite: false }
              : { status: action };
    const res = await this.submissions.updateMany({ _id: { $in: valid } }, { $set: set });
    return { ok: true, changed: res.modifiedCount };
  }

  async destroy(ids: string[]) {
    const valid = ids.filter((id) => isValidObjectId(id)).slice(0, 1000);
    const res = await this.submissions.deleteMany({ _id: { $in: valid } });
    return { ok: true, deleted: res.deletedCount };
  }

  async addNote(sid: string, text: string, by: string) {
    const clean = text.trim().slice(0, 4000);
    if (!clean) throw new BadRequestException("The note is empty.");
    if (!isValidObjectId(sid)) throw new NotFoundException("No such entry.");
    const res = await this.submissions.updateOne(
      { _id: sid },
      { $push: { notes: { text: clean, by, at: new Date() } } },
    );
    if (res.matchedCount === 0) throw new NotFoundException("No such entry.");
    return { ok: true };
  }

  async resend(sid: string, only: string[] | undefined) {
    if (!isValidObjectId(sid)) throw new NotFoundException("No such entry.");
    const row = await this.submissions.findById(sid).lean();
    if (!row) throw new NotFoundException("No such entry.");
    const form = await this.site.forAdmin(row.form);
    const sent = await this.site.notify(row.form, form, row as FormSubmission & { _id: unknown }, only);
    return { ok: true, sent };
  }
}

/* ------------------------------------------------------------ cleaning */

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

function cleanL(value: unknown, max: number): L {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return { ka: str(v.ka, max), en: str(v.en, max) };
}

function cleanHtml(value: unknown, max: number): L {
  const l = cleanL(value, max);
  const strip = (s: string) => s.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  return { ka: strip(l.ka), en: strip(l.en) };
}

function mergeSettings(settings: Partial<FormSettings> | undefined): FormSettings {
  const s = settings ?? {};
  return {
    confirmation: { ...DEFAULT_SETTINGS.confirmation, ...(s.confirmation ?? {}) },
    limit: { ...DEFAULT_SETTINGS.limit, ...(s.limit ?? {}) },
    schedule: { ...DEFAULT_SETTINGS.schedule, ...(s.schedule ?? {}) },
  };
}

function cleanSettings(value: unknown): FormSettings {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, Record<string, unknown>>;
  const c = v.confirmation ?? {};
  const l = v.limit ?? {};
  const s = v.schedule ?? {};
  const type = c.type === "page" || c.type === "url" ? c.type : "message";
  const url = str(c.url, 500).trim();
  if (type === "page" && !url.startsWith("/")) throw new BadRequestException("Choose the page to send people to.");
  if (type === "url" && !/^https?:\/\//i.test(url)) throw new BadRequestException("The address to send people to must start with https://.");
  const when = (x: unknown) => {
    const t = str(x, 40);
    return t && Number.isFinite(Date.parse(t)) ? t : "";
  };
  return {
    confirmation: { type, message: cleanHtml(c.message, 20_000), url, after: c.after === "reset" ? "reset" : "hide" },
    limit: {
      enabled: l.enabled === true,
      max: Math.max(1, Math.min(1_000_000, Math.floor(Number(l.max) || 100))),
      message: cleanL(l.message, 1000),
    },
    schedule: {
      enabled: s.enabled === true,
      start: when(s.start),
      end: when(s.end),
      pending: cleanL(s.pending, 1000),
      expired: cleanL(s.expired, 1000),
    },
  };
}

function cleanNotifications(value: unknown): FormNotification[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 20).map((raw) => {
    const n = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const to = (n.to && typeof n.to === "object" ? n.to : {}) as Record<string, unknown>;
    return {
      id: str(n.id, 60) || randomUUID(),
      name: str(n.name, 120) || "Notification",
      enabled: n.enabled === true,
      to: { type: to.type === "field" ? "field" : "email", email: str(to.email, 1000), field: str(to.field, 60) },
      subject: str(n.subject, 300),
      body: cleanHtml({ ka: n.body, en: "" }, 50_000).ka,
      fromName: str(n.fromName, 120),
      fromEmail: str(n.fromEmail, 200),
      replyTo: str(n.replyTo, 200),
      bcc: str(n.bcc, 1000),
    };
  });
}

const NAME = /^[A-Za-z][\w-]{0,39}$/;
const CLASS = /^[A-Za-z_][\w -]{0,79}$/;

/** A form's fields as the editor sent them, held to what the site can draw. */
export function cleanFields(value: unknown): FieldDef[] {
  if (!Array.isArray(value)) throw new BadRequestException("fields must be a list.");
  const used = new Set<string>();
  const out: FieldDef[] = [];
  value.slice(0, 200).forEach((raw, i) => {
    const f = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const kind = String(f.kind ?? "");
    const name = uniqueName(f.name, `field_${i + 1}`, used);
    const width = WIDTHS.includes(f.width as Width) && f.width !== "full" ? (f.width as Width) : undefined;
    const className = typeof f.className === "string" && CLASS.test(f.className.trim()) ? f.className.trim() : undefined;
    if (kind === "section" || kind === "html") {
      out.push({
        kind,
        name,
        label: kind === "section" ? cleanL(f.label, 300) : undefined,
        text: kind === "html" ? cleanHtml(f.text, 20_000) : cleanL(f.text, 2000),
        ...(width ? { width } : {}),
        ...(className ? { className } : {}),
      });
      return;
    }
    if (kind === "group" || kind === "rows") {
      const inner = cleanInputs(kind === "group" ? f.fields : f.columns, name);
      if (inner.length === 0) throw new BadRequestException(`“${cleanL(f.label, 300).ka || name}” needs at least one field inside it.`);
      out.push(
        kind === "group"
          ? { kind, name, label: cleanL(f.label, 300), fields: inner, ...(className ? { className } : {}) }
          : {
              kind,
              name,
              label: cleanL(f.label, 300),
              columns: inner,
              addLabel: cleanL(f.addLabel, 120),
              ...(f.required === true ? { required: true } : {}),
              ...(className ? { className } : {}),
            },
      );
      return;
    }
    out.push(cleanInput(f, name, width, className, i));
  });
  return out;
}

/** The inputs inside a group or a repeat field: no further nesting, nothing merely shown. */
function cleanInputs(value: unknown, parent: string): InputDef[] {
  const list = Array.isArray(value) ? value.slice(0, 40) : [];
  const used = new Set<string>();
  return list.map((raw, i) => {
    const f = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const width = WIDTHS.includes(f.width as Width) && f.width !== "full" ? (f.width as Width) : undefined;
    return cleanInput(f, uniqueName(f.name, `${parent}_${i + 1}`.slice(0, 40), used), width, undefined, i);
  });
}

function uniqueName(raw: unknown, fallback: string, used: Set<string>): string {
  let name = typeof raw === "string" && NAME.test(raw) ? raw : fallback;
  while (used.has(name)) name = `${name}_2`.slice(0, 40);
  used.add(name);
  return name;
}

function cleanInput(f: Record<string, unknown>, name: string, width: Width | undefined, className: string | undefined, i: number): InputDef {
  const kind = String(f.kind ?? "");
  if (!(INPUT_KINDS as readonly string[]).includes(kind)) {
    throw new BadRequestException(`Field ${i + 1} is of a kind the forms do not have (${kind}).`);
  }
  const field: Record<string, unknown> = { kind, name, label: cleanL(f.label, 300) };
  if (f.required === true && kind !== "hidden") field.required = true;
  if (width) field.width = width;
  if (className) field.className = className;
  const placeholder = cleanL(f.placeholder, 300);
  if (placeholder.ka || placeholder.en) field.placeholder = placeholder;
  const help = cleanL(f.help, 500);
  if (help.ka || help.en) field.help = help;
  if (typeof f.default === "string" && f.default) field.default = f.default.slice(0, 300);
  if (kind === "consent") field.text = cleanHtml(f.text, 2000);
  if (kind === "file") field.accept = ".pdf,.doc,.docx";
  if (kind === "number" && Number.isInteger(Number(f.digits)) && Number(f.digits) > 0 && Number(f.digits) <= 30) {
    field.digits = Number(f.digits);
  }
  if (kind === "select" || kind === "radio" || kind === "checkbox") {
    const from = f.optionsFrom === "clubs" || f.optionsFrom === "schools" || f.optionsFrom === "page" ? f.optionsFrom : undefined;
    if (kind !== "checkbox" && from) field.optionsFrom = from;
    if ((kind === "radio" || kind === "checkbox") && (f.display === "pills" || f.display === "column")) field.display = f.display;
    const seen = new Set<string>();
    const options: Option[] = [];
    for (const [j, o] of (Array.isArray(f.options) ? f.options : []).slice(0, 300).entries()) {
      const opt = (o && typeof o === "object" ? o : {}) as Record<string, unknown>;
      const label = cleanL(opt.label, 300);
      let v = str(opt.value, 200).trim() || label.ka.trim() || label.en.trim() || `option-${j + 1}`;
      while (seen.has(v)) v = `${v}-2`;
      seen.add(v);
      options.push({ value: v, label });
    }
    if (options.length === 0 && !field.optionsFrom) {
      throw new BadRequestException(`“${(field.label as L).ka || (field.label as L).en || name}” needs at least one choice.`);
    }
    field.options = field.optionsFrom ? [] : options;
  }
  return field as unknown as InputDef;
}
