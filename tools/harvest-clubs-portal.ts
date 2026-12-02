/**
 * Reads clubs.ibsu.edu.ge — its news, projects, team, contact and "about"
 * pages — into `seed/clubs-portal/`, so the portal can be retired into the
 * main site (2.12, client).
 *
 *     npx tsx tools/harvest-clubs-portal.ts [--only=news|projects|pages]
 *
 * Read-only on both ends: it fetches the portal and writes JSON, and never
 * opens a database. `tools/import-clubs-portal.ts` is what loads the result.
 * The clubs themselves were harvested on 30.11 (`clubs.json`).
 *
 * Polite by construction: one request at a time with a pause between them.
 * The portal is a small PHP site nobody is watching, and the whole of it is
 * a couple of hundred pages.
 *
 * The portal's `/en/` pages carry the same Georgian text (see the README),
 * so only `/ka/` is read.
 */
import fs from "node:fs";
import path from "node:path";

const BASE = "https://clubs.ibsu.edu.ge/ka";
const OUT = path.resolve(__dirname, "..", "seed", "clubs-portal");
const only = process.argv.find((a) => a.startsWith("--only="))?.slice("--only=".length);
const PAUSE_MS = 700;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string): Promise<string | null> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": "Mozilla/5.0 (ibsu-site migration)" },
        signal: AbortSignal.timeout(30000),
        redirect: "follow",
      });
      await sleep(PAUSE_MS);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (!(res.headers.get("content-type") ?? "").includes("html")) throw new Error("not HTML");
      return await res.text();
    } catch (error) {
      if (attempt === 3) {
        console.log(`  ! ${url}: ${(error as Error).message}`);
        return null;
      }
      await sleep(2000 * attempt);
    }
  }
  return null;
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  ldquo: "“", rdquo: "”", bdquo: "„", lsquo: "‘", rsquo: "’", ndash: "–", mdash: "—", hellip: "…",
  times: "×", laquo: "«", raquo: "»", shy: "",
};
function decode(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m);
}
const strip = (html: string) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/** `03 / 25 / 2025` → `2025-03-25`; the portal prints month first. */
function isoDate(text: string): string | null {
  const m = /(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})/.exec(text);
  if (!m) return null;
  return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

/**
 * The paragraphs an editor wrote, as clean HTML: `<p>`s of text, line
 * breaks inside them kept. The portal stores plain text with newlines in a
 * single `<p>`, padded with `&nbsp;` lines; each non-empty line becomes a
 * paragraph of its own.
 */
function bodyHtml(raw: string): string {
  const text = decode(
    raw
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
      .replace(/<[^>]+>/g, ""),
  );
  return text
    .split(/\n+/)
    .map((line) => line.replace(/ /g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((line) => `<p>${line.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`)
    .join("\n");
}

interface Entry {
  sourceId: number;
  sourceUrl: string;
  title: string;
  date: string | null;
  body: string;
  /** the listing's thumbnail, else the first photograph */
  cover: string | null;
  gallery: string[];
}

/** One news item or project page: the same template serves both. */
function parseEntry(html: string, url: string, id: number, listCover: string | null): Entry {
  const title = strip(/<div class="page_description">[\s\S]*?<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "");
  const date = isoDate(/<div class="enty-meta">([\s\S]*?)<\/div>/.exec(html)?.[1] ?? "");
  const content = /<div class="entry-content">([\s\S]*?)<div class="oi_custom_heading_holder">/.exec(html)?.[1]
    ?? /<div class="entry-content">([\s\S]*?)<\/main>/.exec(html)?.[1]
    ?? "";
  const first = /<div class="col-md-12 mb-30">([\s\S]*?)<\/div>/.exec(content)?.[1] ?? "";
  const gallery = [
    ...new Set(
      [...html.matchAll(/<a href="([^"]+)" data-rel="lightcase[^"]*"/g)]
        .map((m) => decode(m[1]))
        .filter((src) => /\/productImg\/[^/]+\.[a-z0-9]+$/i.test(src)),
    ),
  ];
  return {
    sourceId: id,
    sourceUrl: url,
    title,
    date,
    body: bodyHtml(first),
    cover: listCover ?? gallery[0] ?? null,
    gallery,
  };
}

/**
 * A listing's items, with the thumbnail beside each. Listings link each
 * item twice (picture and "see in full") and show its date; the id is all
 * that is needed from them, and the thumbnail is kept because some items
 * have it and no gallery.
 */
function listItems(html: string, kind: "news" | "project"): { id: number; thumb: string | null }[] {
  const out = new Map<number, string | null>();
  const re = new RegExp(`https://clubs\\.ibsu\\.edu\\.ge/ka/${kind}/(\\d+)`, "g");
  for (const m of html.matchAll(re)) {
    const id = Number(m[1]);
    if (out.has(id)) continue;
    // the item's thumbnail is inside the link that opens it, so it is the
    // first image after the link's own start — and before the next item
    const after = html.slice(m.index, m.index + 1200).split(/class="blog_article_holder/)[0];
    const img = /<img[^>]+src="([^"]+)"/.exec(after);
    const src = img ? decode(img[1]) : null;
    out.set(id, src && /\/productImg\/[^/]+\.[a-z0-9]+$/i.test(src) ? src : null);
  }
  return [...out].map(([id, thumb]) => ({ id, thumb }));
}

async function harvestList(kind: "news" | "project", file: string): Promise<void> {
  console.log(`\n${kind}`);
  const items = new Map<number, string | null>();
  for (let page = 1; page <= 60; page++) {
    const html = await get(`${BASE}/${kind}${page > 1 ? `?page=${page}` : ""}`);
    if (!html) break;
    const found = listItems(html, kind).filter((i) => !items.has(i.id));
    console.log(`  page ${page}: ${found.length} new`);
    if (found.length === 0) break;
    for (const i of found) items.set(i.id, i.thumb);
  }
  const entries: Entry[] = [];
  for (const [id, thumb] of [...items].sort((a, b) => a[0] - b[0])) {
    const url = `${BASE}/${kind}/${id}`;
    const html = await get(url);
    if (!html) continue;
    const entry = parseEntry(html, url, id, thumb);
    entries.push(entry);
    console.log(`  ${id} ${entry.date ?? "????-??-??"} ${entry.gallery.length} photos  ${entry.title.slice(0, 60)}`);
  }
  fs.writeFileSync(path.join(OUT, file), JSON.stringify(entries, null, 2) + "\n");
  console.log(`  → ${file}: ${entries.length}`);
}

/** The portal's text pages, as their HTML: the importer decides their shape. */
async function harvestPages(): Promise<void> {
  console.log("\npages");
  const pages: Record<string, string> = {};
  for (const name of ["page/2", "team", "contact", "join", "start", "activity", "goods"]) {
    const html = await get(`${BASE}/${name}`);
    if (!html) continue;
    const main = /<div id="primary" class="content-area"[^>]*>([\s\S]*)<footer/.exec(html)?.[1] ?? html;
    pages[name] = main.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\n\s*\n+/g, "\n");
    console.log(`  ${name}: ${pages[name].length} chars`);
  }
  fs.writeFileSync(path.join(OUT, "pages.json"), JSON.stringify(pages, null, 2) + "\n");
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT, { recursive: true });
  if (!only || only === "news") await harvestList("news", "news.json");
  if (!only || only === "projects") await harvestList("project", "projects.json");
  if (!only || only === "pages") await harvestPages();
}

void main();
