/**
 * Writes captured meta components (the site's tools/meta-capture.mjs) into
 * the pages' `sitePages` records, so every designed section is stored as a
 * component an editor can change in the page builder.
 *
 *   npx tsx tools/apply-meta.ts --in=meta.json [--dry]
 *   npx tsx tools/apply-meta.ts --strip [--dry]     # take every stored component out again
 *
 * Against the database in `MONGO_URI`, or the one the API's own `.env`
 * names. For each page it keeps what the record already says — the order an
 * editor chose, hidden sections, the blocks put between them — and sets
 * each designed section's `meta`, in the published version and in a waiting
 * draft alike. A page without a record gets one, published, holding its
 * sections in the page file's order. Nothing else in the record changes.
 *
 * `--strip` is the way back inside one database: every `meta` removed, the
 * pages drawn by their page files again. (The other way back is the old
 * database itself: ops/use-db.sh.)
 */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";

const BACKEND = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const strip = args.includes("--strip");
const input = args.find((a) => a.startsWith("--in="))?.slice(5);

function setting(key: string): string | undefined {
  if (process.env[key]) return process.env[key];
  const env = path.join(BACKEND, ".env");
  if (!fs.existsSync(env)) return undefined;
  for (const line of fs.readFileSync(env, "utf8").split("\n")) {
    const match = new RegExp(`^\\s*${key}\\s*=\\s*(.*)$`).exec(line);
    if (match) return match[1].trim().replace(/^["']|["']$/g, "");
  }
  return undefined;
}
const safe = (uri: string) => uri.replace(/\/\/([^/@]*)@/, (_m, c: string) => `//${c.split(":")[0]}:***@`);

type Entry = { id: string; native?: string; kind?: string; lang?: string; hidden?: boolean; meta?: unknown };
interface Captured {
  routes: Record<string, { order?: string[]; sections?: Record<string, unknown | null>; error?: string }>;
}

const pageKey = (route: string) => {
  const trimmed = route.replace(/^\/+|\/+$/g, "");
  return trimmed ? trimmed.replace(/\//g, "~") : "index";
};

/** The site's own merge (src/blocks/sections.ts `arrange`), so the stored order is the one the page shows. */
function arrange(codeIds: string[], saved: Entry[]): Entry[] {
  const fromCode = (id: string): Entry => ({ id, native: id });
  if (saved.length === 0) return codeIds.map(fromCode);
  const known = new Set(codeIds);
  const out: Entry[] = [];
  const placed = new Set<string>();
  // a section is there once per language: for both, or a version for each (26.12)
  const shown = new Set<string>();
  for (const entry of saved) {
    if (typeof entry.native === "string") {
      const langs = entry.lang === "ka" || entry.lang === "en" ? [entry.lang] : ["ka", "en"];
      if (!known.has(entry.native) || langs.some((l) => shown.has(`${entry.native} ${l}`))) continue;
      for (const l of langs) shown.add(`${entry.native} ${l}`);
      placed.add(entry.native);
    }
    out.push(entry);
  }
  codeIds.forEach((id, i) => {
    if (placed.has(id)) return;
    let atIndex = 0;
    for (let j = i - 1; j >= 0; j--) {
      const k = out.findLastIndex((e) => e.native === codeIds[j]);
      if (k >= 0) {
        atIndex = k + 1;
        break;
      }
    }
    out.splice(atIndex, 0, fromCode(id));
    placed.add(id);
  });
  return out;
}

function withMeta(entries: Entry[], order: string[], sections: Record<string, unknown | null>): Entry[] {
  return arrange(order, entries).map((entry) => {
    if (typeof entry.native !== "string") return entry;
    const meta = sections[entry.native];
    const { meta: _old, ...rest } = entry;
    return meta ? { ...rest, meta } : rest;
  });
}

const stripped = (entries: Entry[]) =>
  entries.map((e) => {
    const { meta: _m, ...rest } = e;
    return rest;
  });

async function main() {
  const uri = setting("MONGO_URI");
  if (!uri) throw new Error("MONGO_URI is not set.");
  console.log(`${dry ? "[dry] " : ""}${strip ? "removing stored components from" : "writing stored components to"} ${safe(uri)}`);
  await mongoose.connect(uri);
  const records = mongoose.connection.db!.collection("records");

  if (strip) {
    const rows = await records.find({ collectionName: "sitePages" }).toArray();
    let n = 0;
    for (const row of rows) {
      const set: Record<string, unknown> = {};
      for (const side of ["data", "draft"] as const) {
        const sections = (row[side] as { sections?: Entry[] } | null)?.sections;
        if (Array.isArray(sections) && sections.some((e) => e.meta)) set[`${side}.sections`] = stripped(sections);
      }
      if (Object.keys(set).length) {
        n++;
        if (!dry) await records.updateOne({ _id: row._id }, { $set: set });
      }
    }
    console.log(`${n} pages cleared`);
  } else {
    if (!input) throw new Error("--in=<meta.json> is needed.");
    const captured = JSON.parse(fs.readFileSync(input, "utf8")) as Captured;
    const top = await records.find({ collectionName: "sitePages" }).sort({ order: -1 }).limit(1).toArray();
    let order = (top[0]?.order as number | undefined) ?? 0;
    let updated = 0;
    let created = 0;
    let sections = 0;
    for (const [route, page] of Object.entries(captured.routes)) {
      if (!page.order || !page.sections) continue;
      const withAny = Object.values(page.sections).some(Boolean);
      if (!withAny) continue;
      sections += Object.values(page.sections).filter(Boolean).length;
      const key = pageKey(route);
      const row = await records.findOne({ collectionName: "sitePages", key });
      if (row) {
        const set: Record<string, unknown> = {};
        const data = row.data as { sections?: Entry[]; route?: string } | null;
        const draft = row.draft as { sections?: Entry[]; route?: string } | null;
        if (data) set["data.sections"] = withMeta(Array.isArray(data.sections) ? data.sections : [], page.order, page.sections);
        if (draft) set["draft.sections"] = withMeta(Array.isArray(draft.sections) ? draft.sections : [], page.order, page.sections);
        // never published: the public page is the page file, so that is what
        // is published, with its components — the waiting draft stays a draft
        if (!data || row.status === "draft") {
          set.data = { ...(data ?? {}), route, custom: false, sections: withMeta(Array.isArray(data?.sections) ? data!.sections! : [], page.order, page.sections) };
          set.status = "published";
          set.publishedAt = new Date();
        }
        if (!dry) await records.updateOne({ _id: row._id }, { $set: set });
        updated++;
      } else {
        const now = new Date();
        if (!dry) {
          await records.insertOne({
            collectionName: "sitePages",
            key,
            order: ++order,
            data: { route, custom: false, sections: withMeta([], page.order, page.sections) },
            draft: null,
            status: "published",
            publishedAt: now,
            createdAt: now,
            updatedAt: now,
            __v: 0,
          });
        }
        created++;
      }
    }
    console.log(`${sections} sections stored as components: ${updated} page records updated, ${created} created`);
  }

  await mongoose.disconnect();

  // the site re-reads the pages
  const url = setting("SITE_REVALIDATE_URL");
  const secret = setting("REVALIDATE_SECRET");
  if (!dry && url && secret) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-revalidate-secret": secret },
      body: JSON.stringify({ tags: ["cms:sitePages"] }),
    }).catch((e: Error) => ({ ok: false, status: e.message }) as unknown as Response);
    console.log(`site told: ${res.ok ? "yes" : `no (${res.status})`}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
