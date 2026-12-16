import { Injectable, Logger } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { Post, type PostDocument } from "../schemas/post.schema";
import { ContentRecord } from "../schemas/content-record.schema";
import { count, queryStems } from "./stem";

/**
 * The website's search over its content (16.12, client: "search every
 * content, in the text and the headings, and first what uses the word
 * most — whatever the best search is").
 *
 * What it holds: every public post (news, the blog, the press, school and
 * club posts), the events, the staff profiles and the Media Centre's
 * stories — the title and the whole text of each, in both languages, as
 * plain text. Kept in memory and rebuilt every few minutes: 3,500 items
 * are some megabytes, and searching them there is a few milliseconds,
 * where a regular expression over every body in Mongo on every keystroke
 * of a live search is not.
 *
 * How it ranks: every word of the query must be somewhere in the item
 * (title or text). Each occurrence counts — one in the title as much as
 * eight in the text, up to three — so the item that uses the words most,
 * and names them in its title, comes first; equal scores, the newer
 * first. Words are matched by their stem (see stem.ts), so ბიბლიოთეკა
 * finds ბიბლიოთეკის and ბიბლიოთეკაში too.
 */
export type SearchKind = "post" | "event" | "staff" | "story";

type Doc = {
  kind: SearchKind;
  /** what the website needs to build the link: a post's slug, a record's id */
  ref: string;
  date: string | null;
  cover: string | null;
  title: { ka: string; en: string };
  text: { ka: string; en: string };
  lower: { ka: { title: string; text: string }; en: { title: string; text: string } };
};

export type SearchHit = {
  kind: SearchKind;
  ref: string;
  title: string;
  snippet: string;
  date: string | null;
  cover: string | null;
};

const TTL = 5 * 60_000;
const TITLE_WEIGHT = 8;

const plain = (s: unknown): string =>
  typeof s !== "string"
    ? ""
    : s
        .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;|&#160;/g, " ")
        .replace(/&#8211;|&ndash;/g, "–")
        .replace(/&#8212;|&mdash;/g, "—")
        .replace(/&quot;|&#8220;|&#8221;|&#822[01];/g, '"')
        .replace(/&amp;/g, "&")
        .replace(/&[a-z#0-9]+;/gi, " ")
        .replace(/https?:\/\/\S+/g, " ")
        .replace(/\s+/g, " ")
        .trim();

const pair = (ka: unknown, en: unknown) => {
  const k = plain(ka);
  const e = plain(en);
  return { ka: k || e, en: e || k };
};

@Injectable()
export class SearchService {
  private readonly log = new Logger(SearchService.name);
  private docs: Doc[] = [];
  private builtAt = 0;
  private building: Promise<void> | null = null;

  constructor(
    @InjectModel(Post.name) private readonly posts: Model<PostDocument>,
    @InjectModel(ContentRecord.name) private readonly records: Model<ContentRecord>,
  ) {}

  private async index(): Promise<Doc[]> {
    if (Date.now() - this.builtAt > TTL && !this.building) {
      this.building = this.build()
        .catch((e) => this.log.error(`search index: ${e}`))
        .finally(() => (this.building = null));
    }
    // the first search waits for the index; later ones use the last one while it refreshes
    if (!this.docs.length && this.building) await this.building;
    return this.docs;
  }

  private async build() {
    const docs: Doc[] = [];
    const now = new Date();
    const posts = await this.posts
      .find({ status: "published", visibility: { $nin: ["private", "password"] }, publishedAt: { $lte: now } })
      .lean()
      .exec();
    for (const p of posts) {
      const title = pair(p.title?.ka, p.title?.en);
      const text = pair(`${p.excerpt?.ka ?? ""} ${p.body?.ka ?? ""}`, `${p.excerpt?.en ?? ""} ${p.body?.en ?? ""}`);
      docs.push(this.doc("post", p.slug, p.publishedAt ? new Date(p.publishedAt).toISOString() : null, p.cover ?? null, title, text));
    }

    const recs = await this.records
      .find({ collectionName: { $in: ["events", "staffProfiles", "mediaStories", "mediaBodies"] }, status: "published" })
      .lean()
      .exec();
    const bodies = new Map<string, { ka: string; en: string }>();
    for (const r of recs) {
      if (r.collectionName !== "mediaBodies") continue;
      const d = r.data as { storyId?: string; blocks?: { en?: string; ge?: string; ka?: string }[] };
      if (!d.storyId) continue;
      const ka = (d.blocks ?? []).map((b) => b.ge ?? b.ka ?? b.en ?? "").join(" ");
      const en = (d.blocks ?? []).map((b) => b.en ?? b.ge ?? "").join(" ");
      bodies.set(String(d.storyId), pair(ka, en));
    }
    for (const r of recs) {
      const d = r.data as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
      if (r.collectionName === "events") {
        docs.push(this.doc("event", String(d.id ?? r.key), d.date ?? null, d.cover ?? null, pair(d.title?.ka, d.title?.en), pair(d.body?.ka, d.body?.en)));
      } else if (r.collectionName === "staffProfiles") {
        const bio = (d.bio ?? []).map((b: { en?: string; ka?: string }) => [b.ka, b.en]);
        const teaching = (d.teaching ?? []).map((c: { c?: string; cka?: string }) => [c.cka, c.c]);
        const ka = [...bio.map((b: string[]) => b[0] ?? b[1]), ...teaching.map((c: string[]) => c[0] ?? c[1])].join(" ");
        const en = [...bio.map((b: string[]) => b[1] ?? b[0]), ...teaching.map((c: string[]) => c[1] ?? c[0])].join(" ");
        docs.push(this.doc("staff", String(d.id ?? r.key), null, null, pair(d.nameka ?? d.name, d.name), pair(ka, en)));
      } else if (r.collectionName === "mediaStories") {
        const id = String(d.id ?? r.key);
        const body = bodies.get(id) ?? { ka: "", en: "" };
        const img = typeof d.img === "string" && /^https?:/.test(d.img) ? d.img : null;
        docs.push(
          this.doc("story", id, d.date ?? null, img, pair(d.ge?.title, d.en?.title), pair(`${d.ge?.excerpt ?? ""} ${body.ka}`, `${d.en?.excerpt ?? ""} ${body.en}`)),
        );
      }
    }
    this.docs = docs;
    this.builtAt = Date.now();
    this.log.log(`search index: ${docs.length} items`);
  }

  private doc(
    kind: SearchKind,
    ref: string,
    date: string | null,
    cover: string | null,
    title: { ka: string; en: string },
    text: { ka: string; en: string },
  ): Doc {
    return {
      kind,
      ref,
      date,
      cover,
      title,
      text,
      lower: {
        ka: { title: title.ka.toLocaleLowerCase(), text: text.ka.toLocaleLowerCase() },
        en: { title: title.en.toLocaleLowerCase(), text: text.en.toLocaleLowerCase() },
      },
    };
  }

  async search(
    q: string,
    locale: "ka" | "en",
    limit = 20,
    skip = 0,
    kind?: SearchKind,
  ): Promise<{ total: number; counts: Record<SearchKind, number>; items: SearchHit[] }> {
    const stems = queryStems(q);
    const counts: Record<SearchKind, number> = { post: 0, event: 0, staff: 0, story: 0 };
    if (!stems.length) return { total: 0, counts, items: [] };
    const scored: { d: Doc; score: number }[] = [];
    for (const d of await this.index()) {
      const l = d.lower[locale];
      let score = 0;
      let all = true;
      for (const s of stems) {
        const inTitle = count(l.title, s);
        const inText = count(l.text, s);
        if (!inTitle && !inText) {
          all = false;
          break;
        }
        score += TITLE_WEIGHT * Math.min(inTitle, 3) + inText;
      }
      if (!all) continue;
      // the whole query as typed, together, is worth more than its words apart
      if (stems.length > 1 && (l.title.includes(q.toLocaleLowerCase()) || l.text.includes(q.toLocaleLowerCase()))) score *= 1.5;
      counts[d.kind]++;
      if (!kind || d.kind === kind) scored.push({ d, score });
    }
    scored.sort((a, b) => b.score - a.score || (b.d.date ?? "").localeCompare(a.d.date ?? ""));
    const items = scored.slice(Math.max(skip, 0), Math.max(skip, 0) + Math.min(Math.max(limit, 1), 50)).map(({ d }) => ({
      kind: d.kind,
      ref: d.ref,
      title: d.title[locale],
      snippet: snippet(d.text[locale], d.lower[locale].text, stems),
      date: d.date,
      cover: d.cover,
    }));
    return { total: scored.length, counts, items };
  }
}

/** the text around the first word found, a line or two of it */
function snippet(text: string, lower: string, stems: string[]): string {
  const at = stems.map((s) => lower.indexOf(s)).filter((i) => i >= 0).sort((a, b) => a - b)[0];
  if (at === undefined) return text.slice(0, 180);
  const start = Math.max(0, text.lastIndexOf(" ", Math.max(0, at - 70)) + 1);
  const end = Math.min(text.length, at + 160);
  return `${start > 0 ? "… " : ""}${text.slice(start, end).trim()}${end < text.length ? " …" : ""}`;
}
