import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { CopyEntry, type CopyEntryDocument } from "../schemas/copy-entry.schema";
import { ContentRecord, type ContentRecordDocument } from "../schemas/content-record.schema";
import { Form, type FormDocument } from "../schemas/form.schema";
import { Post, type PostDocument } from "../schemas/post.schema";
import { findCollection } from "../content-model/catalogue";
import { titleIn } from "../content/naming";

/**
 * Where a piece of the page is kept.
 *
 * In the page builder an editor points at a sentence and wants to change
 * it; what they cannot be expected to know is whether it is page copy, a
 * field of a record, a post's title or a form's label (24.12, client:
 * "every text value on the website should be editable"). This answers that:
 * the text as the page shows it goes in, and what holds it comes out — a
 * copy entry to edit on the spot, or the record to open.
 *
 * `texts` are the same place read at several widths, the narrowest first —
 * the words under the pointer, then the line they are part of — because a
 * heading may be drawn word by word, and a paragraph's bold run is a
 * fragment of its value. The first width something matches exactly wins;
 * only when none does is a text looked for inside longer ones, and last of
 * all the other way round: a line the page puts together — "Business ·
 * Law" — is answered with the texts it is made of.
 */

export interface CopyHit {
  path: string;
  leaf: string;
  namespace: string;
  values: Record<string, string>;
  draft: Record<string, string> | null;
  placeholders: string[];
  multiline: boolean;
}

export interface RecordHit {
  kind: "record" | "post" | "form";
  /** the collection's name; empty for a post or a form */
  collection: string;
  /** what the admin calls it: "Programmes", "Posts" */
  label: string;
  /** the record's key, the post's id, the form's key */
  key: string;
  title: string;
}

export interface Located {
  copy: CopyHit[];
  records: RecordHit[];
}

/** Something on the page that came out of a record, by the record's name or by an address it holds. */
export interface Ref {
  collection: string;
  key?: string;
  address?: string;
}

/** The pages' own arrangements are what the builder is editing; it looks in those itself. */
const NOT_SEARCHED = ["sitePages"];

const LIMIT = 6;

@Injectable()
export class LocateService {
  constructor(
    @InjectModel(CopyEntry.name) private readonly copy: Model<CopyEntryDocument>,
    @InjectModel(ContentRecord.name) private readonly records: Model<ContentRecordDocument>,
    @InjectModel(Post.name) private readonly posts: Model<PostDocument>,
    @InjectModel(Form.name) private readonly forms: Model<FormDocument>,
  ) {}

  async locate(input: {
    texts: string[];
    namespaces: string[];
    locale: "ka" | "en";
    post?: string;
    refs?: Ref[];
    page?: string;
  }): Promise<Located> {
    // as read, and without the dash or bullet the page may have put before it
    const texts = [...new Set(input.texts.map(plain).flatMap((t) => [t, t.replace(/^[\s–—•·|:,-]+|[\s–—•·|:,-]+$/g, "")]))]
      .filter((t) => /[\p{L}\p{N}]/u.test(t))
      .slice(0, 12);

    // the picture or link pointed at is a record's: that record comes first
    const refs = [...(input.refs ?? []), ...(input.post ? [{ collection: "posts", key: input.post }] : [])];
    const ownHit = unique((await Promise.all(refs.map((ref) => this.holding(ref)))).flat()).slice(0, LIMIT);
    if (texts.length === 0) return { copy: [], records: ownHit };

    const copy = await this.inCopy(texts, input.namespaces, input.locale);
    // words of the page itself are the answer; no need to read the records
    if (copy.exact.length > 0 && copy.exact[0].near) {
      return { copy: copy.exact.slice(0, LIMIT).map((h) => h.hit), records: ownHit };
    }
    const records = await this.inRecords(texts, input.page);
    if (copy.exact.length > 0 || records.exact.length > 0 || ownHit.length > 0) {
      return {
        copy: copy.exact.slice(0, LIMIT).map((h) => h.hit),
        records: unique([...ownHit, ...records.exact]).slice(0, LIMIT),
      };
    }
    if (copy.within.length > 0 || records.within.length > 0) {
      return { copy: copy.within.slice(0, LIMIT).map((h) => h.hit), records: records.within.slice(0, LIMIT) };
    }
    return {
      copy: copy.parts.slice(0, LIMIT).map((h) => h.hit),
      records: copy.parts.length > 0 ? [] : records.parts.slice(0, LIMIT),
    };
  }

  /** The records a reference means: the one it names, or those that hold its address. */
  private async holding(ref: Ref): Promise<RecordHit[]> {
    if (ref.collection === "posts") {
      const where = ref.key
        ? { slug: ref.key }
        : ref.address
          ? { $or: [{ cover: ref.address }, { "gallery.image": ref.address }] }
          : null;
      if (!where) return [];
      const posts = await this.posts.find(where).select("title").limit(3).lean().exec();
      return posts.map((p) => ({ kind: "post" as const, collection: "", label: "Posts", key: String(p._id), title: named(p.title) }));
    }
    const collection = findCollection(ref.collection);
    if (!collection) return [];
    const records = await this.records
      .find({ collectionName: collection.name, status: { $ne: "archived" } })
      .select("key data draft")
      .lean<{ key: string; data: unknown; draft: unknown }[]>()
      .exec();
    const hits = records.filter((record) => {
      const content = (record.draft ?? record.data ?? {}) as Record<string, unknown>;
      // a Navigator address leaves out the `wp-` its imported records are keyed with
      if (ref.key) return [ref.key, ref.key.replace(/^wp-/, "")].some((key) => [record.key, content.id, content.slug].includes(key));
      return ref.address ? holds(content, ref.address) : false;
    });
    return hits.slice(0, 3).map((record) => ({
      kind: "record" as const,
      collection: collection.name,
      label: collection.label,
      key: record.key,
      title: titleIn(collection, (record.draft ?? record.data ?? {}) as Record<string, unknown>) || record.key,
    }));
  }

  private async inCopy(texts: string[], namespaces: string[], locale: "ka" | "en") {
    const entries = await this.copy.find().lean<(CopyEntry & { path: string })[]>().exec();
    const isNear = (path: string) => namespaces.some((ns) => path === ns || path.startsWith(`${ns}.`));
    const exact: { hit: CopyHit; rank: number; near: boolean }[] = [];
    const within: { hit: CopyHit; rank: number; near: boolean }[] = [];
    const parts: { hit: CopyHit; rank: number; near: boolean }[] = [];
    const other = locale === "ka" ? "en" : "ka";
    const byPath = new Map(entries.map((e) => [e.path, { ...e.values, ...(e.draft ?? {}) }]));

    for (const entry of entries) {
      const now = { ...entry.values, ...(entry.draft ?? {}) };
      const near = isNear(entry.path);
      let best = -1;
      let inside = -1;
      let part = 0;
      for (const lang of [locale, other] as const) {
        const raw = now[lang];
        if (!raw) continue;
        const value = plain(raw);
        const patterns = /\{\w/.test(raw) ? asPatterns(raw) : [];
        texts.forEach((text, width) => {
          const rank = width * 2 + (lang === locale ? 0 : 1);
          if (value === text || patterns.some((p) => p.test(text))) {
            if (best < 0 || rank < best) best = rank;
          } else if (text.length >= 4 && value.length > text.length && value.includes(text)) {
            if (inside < 0 || rank < inside) inside = rank;
          } else if (width === 0 && lang === locale && isPart(value, text)) {
            part = value.length;
          }
        });
      }
      // A figure — `600+`, or one the site counts, `{count}` — is known by the
      // words kept beside it: `clubs` for `clubsFigure`. Several on a page may
      // read the same, and any number fits a counted one; the nearest words
      // tell them apart, the wider readings holding the neighbours' too.
      if (near && isFigure(texts[0]) && (/Figure$/.test(entry.path) || isCount(now[locale] ?? ""))) {
        const label = plain(byPath.get(entry.path.replace(/Figure$/, ""))?.[locale] ?? "");
        const width = label ? texts.findIndex((text) => text.includes(label)) : -1;
        if (width >= 0) best = width - 100;
        else if (best < 0 && isCount(now[locale] ?? "")) best = 60;
      }
      const hit: CopyHit = {
        path: entry.path,
        namespace: entry.namespace,
        leaf: entry.path.startsWith(`${entry.namespace}.`) ? entry.path.slice(entry.namespace.length + 1) : entry.path,
        values: entry.values,
        draft: entry.draft ?? null,
        placeholders: entry.placeholders ?? [],
        multiline: entry.multiline ?? false,
      };
      if (best !== -1) exact.push({ hit, rank: best, near });
      else if (inside >= 0) within.push({ hit, rank: inside, near });
      // the longest part first: the more of the line it is, the likelier it is meant
      else if (part > 0) parts.push({ hit, rank: -part, near });
    }
    const order = (a: { rank: number; near: boolean }, b: { rank: number; near: boolean }) =>
      Number(b.near) - Number(a.near) || a.rank - b.rank;
    return { exact: exact.sort(order), within: within.sort(order), parts: parts.sort(order) };
  }

  /**
   * Read through rather than queried: the words can sit at any depth of any
   * collection's shape. Three thousand records, once per click on a text
   * that is not page copy.
   *
   * `page` is the end of the page's address, which on a journal's page is the
   * journal: that record's words come before a namesake's elsewhere, and its
   * numbers count too, which anywhere else would match half the site.
   */
  private async inRecords(texts: string[], page?: string): Promise<{ exact: RecordHit[]; within: RecordHit[]; parts: RecordHit[] }> {
    const exact: { hit: RecordHit; rank: number }[] = [];
    const within: { hit: RecordHit; rank: number }[] = [];
    const parts: { hit: RecordHit; rank: number }[] = [];
    const consider = (content: unknown, hit: () => RecordHit, own = false) => {
      let best = -1;
      let inside = -1;
      let part = 0;
      eachText(content, (raw) => {
        const value = plain(raw);
        texts.forEach((text, width) => {
          if (value === text) best = best < 0 ? width : Math.min(best, width);
          else if (text.length >= 8 && value.length > text.length && value.includes(text)) {
            inside = inside < 0 ? width : Math.min(inside, width);
          } else if (width === 0 && isPart(value, text)) {
            part += value.length;
          }
        });
      }, own);
      const first = own ? 100 : 0;
      if (best >= 0) exact.push({ hit: hit(), rank: best - first });
      else if (inside >= 0) within.push({ hit: hit(), rank: inside - first });
      // a record holding several of the line's parts is the one it was made from
      else if (part > 0) parts.push({ hit: hit(), rank: -part });
    };

    const records = this.records
      .find({ collectionName: { $nin: NOT_SEARCHED }, status: { $ne: "archived" } })
      .select("collectionName key data draft")
      .lean<{ collectionName: string; key: string; data: unknown; draft: unknown }[]>()
      .cursor();
    for await (const record of records as unknown as AsyncIterable<{ collectionName: string; key: string; data: unknown; draft: unknown }>) {
      const collection = findCollection(record.collectionName);
      if (!collection) continue;
      const content = record.draft ?? record.data;
      consider(content, () => ({
        kind: "record",
        collection: collection.name,
        label: collection.label,
        key: record.key,
        title: titleIn(collection, (content ?? {}) as Record<string, unknown>) || record.key,
      }), Boolean(page) && [record.key, (content as { id?: unknown })?.id, (content as { slug?: unknown })?.slug].includes(page));
    }

    const forms = await this.forms.find().lean<(Form & { key: string })[]>().exec();
    for (const form of forms) {
      consider(form, () => ({ kind: "form", collection: "", label: "Forms", key: form.key, title: named(form.title) }));
    }

    const titled = await this.posts
      .find({ $or: [{ "title.ka": { $in: texts } }, { "title.en": { $in: texts } }] })
      .select("title")
      .limit(LIMIT)
      .lean()
      .exec();
    for (const post of titled) {
      exact.push({ hit: { kind: "post", collection: "", label: "Posts", key: String(post._id), title: named(post.title) }, rank: 0 });
    }

    const byRank = (a: { rank: number }, b: { rank: number }) => a.rank - b.rank;
    const inOrder = (hits: { hit: RecordHit; rank: number }[]) => hits.sort(byRank).map((h) => h.hit);
    return { exact: inOrder(exact), within: inOrder(within), parts: inOrder(parts) };
  }
}

/** A stored text as the page shows it: no markup, one space where there were several. */
function plain(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|~~/g, "")
    .replace(/&nbsp;| /g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/[​⁣]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Whether a record holds an address, as it is kept rather than as the page writes it. */
function holds(content: unknown, address: string): boolean {
  const digits = /^tel:/i.test(address) ? address.replace(/\D/g, "") : "";
  const bare = address.replace(/^(mailto|tel):/i, "");
  // the newsroom's pictures: `assets/photos/media/8230.jpg` is shown as `/photos/media/8230.webp`
  const stem = (path: string) => path.replace(/^(assets)?\//, "").replace(/\.\w+$/, "");
  const photo = address.startsWith("/photos/") ? stem(address) : null;
  let found = false;
  eachText(content, (text) => {
    if (found) return;
    found =
      text === address ||
      (digits ? text.replace(/\D/g, "").includes(digits) : bare.length >= 6 && text.includes(bare)) ||
      (photo !== null && text.startsWith("assets/") && stem(text) === photo);
  });
  return found;
}

/** A number as a figure shows it, with a sign or two round it. */
const isFigure = (text: string): boolean => /^\D{0,4}\d[\d ,.]*\D{0,4}$/.test(text);

/** A text that is a number put in by the page, and at most a sign or two. */
const isCount = (raw: string): boolean => /^[^\w{]{0,3}\{\w+\}[^\w{]{0,3}$/.test(raw.trim());

/** A whole phrase of the line, and enough of one to be worth offering. */
function isPart(value: string, text: string): boolean {
  if (value.length < 3 || value.length >= text.length || value.length < text.length * 0.25) return false;
  const at = text.indexOf(value);
  if (at < 0) return false;
  const edge = (c: string | undefined) => c === undefined || !/[\p{L}\p{N}]/u.test(c);
  return edge(text[at - 1]) && edge(text[at + value.length]);
}

const literally = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * `{count} programmes` → /^.+ programmes$/ — a text with a value put into
 * it. A plural (`{n, plural, one {# story} other {# stories}}`) reads as any
 * one of its forms, with a number for the #.
 */
function asPatterns(raw: string): RegExp[] {
  if (/\{[^{}]*\{/.test(raw)) {
    return [...raw.matchAll(/\{([^{}]*#[^{}]*)\}/g)]
      .map((form) => plain(form[1]))
      .filter((form) => form.replace("#", "").trim().length > 0)
      .map((form) => new RegExp(`^${form.split("#").map(literally).join("[\\d .,]+")}$`));
  }
  const parts = plain(raw).split(/\{\w+(?:,[^}]*)?\}/);
  // "{a} {b}" would match anything
  if (parts.join("").trim().length < 3) return [];
  return [new RegExp(`^${parts.map(literally).join(".{1,80}?")}$`)];
}

function eachText(value: unknown, visit: (text: string) => void, numbers = false, depth = 0): void {
  if (depth > 12) return;
  if (numbers && typeof value === "number") return visit(String(value));
  if (typeof value === "string") {
    if (value) visit(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) eachText(item, visit, numbers, depth + 1);
    return;
  }
  if (value && typeof value === "object" && !(value instanceof Date)) {
    for (const item of Object.values(value)) eachText(item, visit, numbers, depth + 1);
  }
}

function named(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const { ka, en } = value as { ka?: unknown; en?: unknown };
    if (typeof ka === "string" && ka) return ka;
    if (typeof en === "string" && en) return en;
  }
  return "";
}

function unique(hits: RecordHit[]): RecordHit[] {
  const seen = new Set<string>();
  return hits.filter((hit) => {
    const id = `${hit.kind}/${hit.collection}/${hit.key}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}
