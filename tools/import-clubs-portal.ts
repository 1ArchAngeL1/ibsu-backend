/**
 * Folds clubs.ibsu.edu.ge into the main site (2.12, client): its news as
 * posts, its projects and its office page as records, its pictures into
 * our bucket.
 *
 *     npx tsx tools/import-clubs-portal.ts --seed        # write seed/records only, no database
 *     set -a; source .env; set +a
 *     npx tsx tools/import-clubs-portal.ts [--dry]        # the real thing, on the VM
 *
 * Reads what `harvest-clubs-portal.ts` wrote to `seed/clubs-portal/`, plus
 * the hand-written `office.json` and `projects-en.json` beside it.
 *
 * Pictures: every one the imported content uses is fetched from the portal,
 * made a WebP no wider than 1920px, and put in the bucket under
 * `clubs-portal/<the portal's file name>.webp`, with a row in the media
 * library (folder `clubs-portal`). Keys are derived from the portal's file
 * names, so `--seed` can write the final URLs without uploading anything,
 * and a re-run finds what it already uploaded.
 *
 * News → posts, filed under `students-life` (so it is in the student-life
 * news grid) and `student-clubs`. A portal item that is already a post — the
 * main site reported many of the same events — is skipped and listed: same
 * story means a title sharing most of its words and a date within three
 * weeks. The three empty items on the portal (no title, no text) are skipped.
 *
 * Re-runnable. Posts are matched on `source` (clubs-portal, the portal's id)
 * and a post an editor has changed since the import is left alone; records
 * are only inserted, never overwritten.
 */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import sharp from "sharp";
import { HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { MediaAssetSchema } from "../src/schemas/media-asset.schema";
import { ContentRecordSchema } from "../src/schemas/content-record.schema";
import { PostSchema } from "../src/schemas/post.schema";
import { CategorySchema } from "../src/schemas/category.schema";
import { env, publicUrl, r2 } from "./wp-common";

const BACKEND = path.resolve(__dirname, "..");
const SRC = path.join(BACKEND, "seed", "clubs-portal");
const RECORDS = path.join(BACKEND, "seed", "records");
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const seedOnly = args.includes("--seed");
/**
 * A folder of the portal's pictures fetched elsewhere, by their portal file
 * names. The portal refuses the VM after a few hundred downloads (403) while
 * answering a laptop; the stragglers are fetched there, copied over, and
 * read from here instead of the network.
 */
const imagesFrom = args.find((a) => a.startsWith("--images-from="))?.slice("--images-from=".length);

/** The bucket's public base; the same one the clubs' logos went to. */
const PUBLIC_BASE =
  process.env.R2_PUBLIC_BASE_URL ?? "https://pub-3b9c629f59504444b8db3be982c59050.r2.dev";

/** The real projects. 8–11 are "Test-ს…" copies of 7; 14–15 are empty. */
const PROJECTS = [4, 5, 6, 7, 12, 13];
const CATEGORY = "student-clubs";
const SOURCE = "clubs-portal:news";

interface Entry {
  sourceId: number;
  sourceUrl: string;
  title: string;
  date: string | null;
  body: string;
  cover: string | null;
  gallery: string[];
}
type L = { ka: string; en: string };

const read = <T>(file: string): T => JSON.parse(fs.readFileSync(path.join(SRC, file), "utf8")) as T;

/* ------------------------------------------------------------- pictures */

/** `.../productImg/95-4868…_n.jpg` → `clubs-portal/95-4868…_n.webp` */
function keyFor(url: string): string {
  const name = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "image");
  const stem = name.replace(/\.[a-z0-9]+$/i, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return `clubs-portal/${stem || "image"}.webp`;
}
const urlFor = (portalUrl: string) => publicUrl(PUBLIC_BASE, keyFor(portalUrl));

/* --------------------------------------------------- text into formats */

/** The harvest's `<p>`s as the plain paragraphs a richtext field holds. */
function paragraphs(html: string): string {
  return html
    .split(/<\/p>\s*/)
    .map((p) =>
      p
        .replace(/<[^>]+>/g, "")
        .replace(/&lt;/g, "<")
        .replace(/&amp;/g, "&")
        .trim(),
    )
    .filter(Boolean)
    .join("\n\n");
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** A post body: the text, then the photographs as the post page's gallery. */
function postBody(entry: Entry, url: (src: string) => string): string {
  const photos = entry.gallery.filter((src) => src !== entry.cover || entry.gallery.length > 1);
  if (photos.length === 0) return entry.body;
  const items = photos
    .map((src) => {
      const href = escape(url(src));
      return `<dl class="gallery-item"><dt class="gallery-icon"><a href="${href}"><img src="${href}" alt="" loading="lazy" /></a></dt></dl>`;
    })
    .join("");
  return `${entry.body}\n<div class="gallery">${items}</div>`;
}

/** Georgian to Latin, the way the old site's slugs were made. */
const GEO: Record<string, string> = {
  ა: "a", ბ: "b", გ: "g", დ: "d", ე: "e", ვ: "v", ზ: "z", თ: "t", ი: "i", კ: "k", ლ: "l", მ: "m",
  ნ: "n", ო: "o", პ: "p", ჟ: "zh", რ: "r", ს: "s", ტ: "t", უ: "u", ფ: "p", ქ: "k", ღ: "gh", ყ: "q",
  შ: "sh", ჩ: "ch", ც: "ts", ძ: "dz", წ: "ts", ჭ: "ch", ხ: "kh", ჯ: "j", ჰ: "h",
};
function slugOf(title: string, id: number): string {
  const latin = [...title.toLowerCase()].map((c) => GEO[c] ?? c).join("");
  const base = latin.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "");
  return `${base || "club-news"}-clubs-${id}`;
}

/* ----------------------------------------------------- same story test */

/**
 * Words that say nothing about which story it is: the university's name,
 * and the words every club item carries ("club", "activity", "meeting",
 * "event", "student", "tournament", "public lecture"). Without them,
 * "ISIC კლუბის აქტივობა" matched "საქველმოქმედო კლუბის აქტივობა".
 * Compared on their first five letters, as `words` cuts them.
 */
const STOP = new Set(
  [
    "და", "the", "of", "in", "and", "ibsu", "ibsu-", "შზსუ", "შზსუ-", "იბსუ", "იბსუ-", "club",
    "კლუბი", "კლუბე", "აქტივ", "შეხვე", "ღონის", "სტუდე", "ტურნი", "საჯარ", "ლექცი",
    "გაიმა", "ჩატარ", "პირვე", "მეორე", "შიდას", "საუნი", "უნივე",
  ].map((w) => w.slice(0, 5)),
);
function words(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .replace(/[„“”"'«».,:;!?()–—\-/×&]/g, " ")
      .split(/\s+/)
      // Georgian words take case endings; their first five letters are the word
      .map((w) => w.slice(0, 5))
      .filter((w) => w.length > 2 && !STOP.has(w)),
  );
}
function sameStory(a: { title: string; date: Date | null }, b: { title: string; date: Date | null }): boolean {
  if (!a.date || !b.date) return false;
  if (Math.abs(a.date.getTime() - b.date.getTime()) > 21 * 86_400_000) return false;
  const x = words(a.title);
  const y = words(b.title);
  if (x.size === 0 || y.size === 0) return false;
  const shared = [...x].filter((w) => y.has(w)).length;
  // against the longer title: one shared word ("ბიზნეს") must not make a
  // two-word portal title the same story as a long headline that has it
  return shared / Math.max(x.size, y.size) >= 0.5;
}

/* ---------------------------------------------------- the two records */

function office() {
  const o = read<{
    intro: L;
    team: { name: L; role: L; email: string; phones: string[]; photo: string | null }[];
    emails: { label: L; email: string }[];
    phones: string[];
  }>("office.json");
  return {
    intro: o.intro,
    team: o.team.map((p) => ({ ...p, photo: p.photo ? urlFor(p.photo) : null })),
    emails: o.emails,
    phones: o.phones,
  };
}

function projects() {
  const en = read<Record<string, { title: string; body: string }>>("projects-en.json");
  return read<Entry[]>("projects.json")
    .filter((p) => PROJECTS.includes(p.sourceId))
    .map((p) => ({
      id: `project-${p.sourceId}`,
      title: { ka: p.title.replace(/^"|"$/g, "").trim(), en: en[p.sourceId]?.title ?? "" },
      date: p.date,
      cover: p.cover ? urlFor(p.cover) : null,
      body: { ka: paragraphs(p.body), en: en[p.sourceId]?.body ?? "" },
      gallery: p.gallery.map(urlFor),
      source: p.sourceUrl,
    }));
}

function writeSeed(): void {
  const officeRow = [{ key: "default", order: 0, data: office() }];
  const projectRows = projects()
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    .map((data, order) => ({ key: data.id, order, data }));
  fs.writeFileSync(path.join(RECORDS, "clubsOffice.json"), JSON.stringify(officeRow, null, 2) + "\n");
  fs.writeFileSync(path.join(RECORDS, "clubProjects.json"), JSON.stringify(projectRows, null, 2) + "\n");
  console.log(`seed: clubsOffice (1), clubProjects (${projectRows.length})`);
}

/* ----------------------------------------------------------------- main */

async function main(): Promise<void> {
  writeSeed();
  if (seedOnly) return;

  const news = read<Entry[]>("news.json").filter((n) => n.title.trim() && (n.body || n.gallery.length));
  await mongoose.connect(env("MONGO_URI"));
  const Media = mongoose.model("MediaAsset", MediaAssetSchema);
  const Records = mongoose.model("ContentRecord", ContentRecordSchema);
  const Posts = mongoose.model("Post", PostSchema);
  const Categories = mongoose.model("Category", CategorySchema);
  const bucket = dry ? null : r2();
  const now = new Date();

  /* --- which news items are already posts */
  const existing = (await Posts.find({}, { title: 1, publishedAt: 1, source: 1, slug: 1 }).lean()) as {
    title: L;
    publishedAt: Date | null;
    source: { collection?: string; key?: string } | null;
    slug: string;
  }[];
  const ours = new Map(
    existing.filter((p) => p.source?.collection === SOURCE).map((p) => [p.source!.key!, p]),
  );
  const others = existing.filter((p) => p.source?.collection !== SOURCE);
  /*
   * Each portal item's likeliest twin among the posts, then each post kept
   * for the one portal item nearest to it in time: two portal items about
   * two lectures a fortnight apart must not both disappear into one post.
   */
  const dateOf = (n: Entry) => (n.date ? new Date(`${n.date}T12:00:00Z`) : null);
  const gap = (a: Date | null, b: Date | null) => (a && b ? Math.abs(a.getTime() - b.getTime()) : Infinity);
  const claims = new Map<string, { item: Entry; gap: number }>();
  for (const n of news) {
    const date = dateOf(n);
    const twins = others
      .filter((p) => sameStory({ title: n.title, date }, { title: p.title.ka, date: p.publishedAt }))
      .sort((a, b) => gap(date, a.publishedAt) - gap(date, b.publishedAt));
    const twin = twins[0];
    if (!twin) continue;
    const held = claims.get(twin.slug);
    if (!held || gap(date, twin.publishedAt) < held.gap) {
      claims.set(twin.slug, { item: n, gap: gap(date, twin.publishedAt) });
    }
  }
  const twinOf = new Map([...claims].map(([slug, c]) => [c.item.sourceId, slug]));
  const duplicates = news
    .filter((n) => twinOf.has(n.sourceId))
    .map((n) => `  ${n.date}  ${n.title.slice(0, 60)}\n      = /posts/${twinOf.get(n.sourceId)}`);
  const toImport = news.filter((n) => !twinOf.has(n.sourceId));
  console.log(`\nnews: ${news.length} with content, ${duplicates.length} already posts, ${toImport.length} to import`);
  if (duplicates.length) console.log(duplicates.join("\n"));

  /* --- pictures */
  const wanted = new Set<string>();
  for (const n of toImport) {
    if (n.cover) wanted.add(n.cover);
    n.gallery.forEach((g) => wanted.add(g));
  }
  for (const p of read<Entry[]>("projects.json").filter((p) => PROJECTS.includes(p.sourceId))) {
    if (p.cover) wanted.add(p.cover);
    p.gallery.forEach((g) => wanted.add(g));
  }
  for (const t of read<{ team: { photo: string | null }[] }>("office.json").team) if (t.photo) wanted.add(t.photo);

  const failed = new Set<string>();
  let uploaded = 0;
  let known = 0;
  const queue = [...wanted];
  const worker = async () => {
    for (let src = queue.shift(); src; src = queue.shift()) {
      const key = keyFor(src);
      if (await Media.exists({ key })) {
        known++;
        continue;
      }
      if (dry) continue;
      try {
        const local = imagesFrom
          ? path.join(imagesFrom, decodeURIComponent(new URL(src).pathname.split("/").pop() ?? ""))
          : null;
        let original: Buffer;
        if (local && fs.existsSync(local)) {
          original = fs.readFileSync(local);
        } else {
          const res = await fetch(src, {
            headers: { "user-agent": "Mozilla/5.0 (ibsu-site migration)" },
            signal: AbortSignal.timeout(30000),
          });
          if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) throw new Error(`HTTP ${res.status}`);
          original = Buffer.from(await res.arrayBuffer());
        }
        const image = sharp(original, { failOn: "error" }).rotate();
        const webp = await image.resize({ width: 1920, withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
        const info = await sharp(webp).metadata();
        const { client, bucket: name } = bucket!;
        let there = false;
        try {
          await client.send(new HeadObjectCommand({ Bucket: name, Key: key }));
          there = true;
        } catch {
          // not there yet, the usual case
        }
        if (!there) {
          await client.send(
            new PutObjectCommand({
              Bucket: name,
              Key: key,
              Body: webp,
              ContentType: "image/webp",
              CacheControl: "public, max-age=31536000, immutable",
            }),
          );
        }
        await Media.create({
          path: urlFor(src),
          key,
          source: "r2",
          originalName: decodeURIComponent(new URL(src).pathname.split("/").pop() ?? ""),
          mime: "image/webp",
          bytes: webp.length,
          width: info.width,
          height: info.height,
          alt: { ka: "", en: "" },
          caption: {},
          folder: "clubs-portal",
          tags: ["clubs-portal"],
          variants: [],
        });
        uploaded++;
        if (uploaded % 50 === 0) console.log(`  … ${uploaded} pictures uploaded`);
      } catch (error) {
        failed.add(src);
        console.log(`  ! ${src}: ${(error as Error).message}`);
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  console.log(`\npictures: ${wanted.size} wanted, ${known} already there, ${uploaded} uploaded, ${failed.size} failed`);

  /* --- the category */
  if (!dry && !(await Categories.exists({ slug: CATEGORY }))) {
    const order = await Categories.countDocuments();
    await Categories.create({
      slug: CATEGORY,
      name: { ka: "სტუდენტური კლუბები", en: "Student clubs" },
      parent: null,
      order,
      description: {
        ka: "სტუდენტური კლუბების სიახლეები, clubs.ibsu.edu.ge-დან გადმოტანილი.",
        en: "News from the student clubs, carried over from clubs.ibsu.edu.ge.",
      },
    });
    console.log(`category: created ${CATEGORY}`);
  }

  /* --- posts */
  let created = 0;
  let updated = 0;
  let kept = 0;
  for (const n of toImport) {
    // a post that lost a picture to a failed upload keeps its portal URL for it
    const swap = (src: string) => (failed.has(src) ? src : urlFor(src));
    const body = postBody(n, swap);
    const doc = {
      slug: slugOf(n.title, n.sourceId),
      title: { ka: n.title, en: "" },
      excerpt: { ka: "", en: "" },
      body: { ka: body, en: "" },
      cover: n.cover ? swap(n.cover) : null,
      categories: ["students-life", CATEGORY],
      tags: ["Clubs portal"],
      status: "published" as const,
      publishedAt: n.date ? new Date(`${n.date}T12:00:00Z`) : now,
      visibility: "public" as const,
      sticky: false,
      allowComments: false,
      authorName: "IBSU",
      // `importedAt` is when this tool last wrote the post: an editor's save
      // after it moves `updatedAt` past it, which is how a re-run knows to
      // keep its hands off
      source: {
        collection: SOURCE,
        key: String(n.sourceId),
        label: "Clubs portal",
        data: { url: n.sourceUrl, importedAt: now.toISOString() },
      },
    };
    const mine = ours.get(String(n.sourceId));
    if (dry) {
      created += mine ? 0 : 1;
      continue;
    }
    if (!mine) {
      await Posts.create(doc);
      created++;
      continue;
    }
    // changed by an editor since this tool last wrote it: theirs now
    const full = (await Posts.findOne({ slug: mine.slug }).lean()) as {
      createdAt?: Date;
      updatedAt?: Date;
      source?: { data?: { importedAt?: string } };
    } | null;
    const written = full?.source?.data?.importedAt ? new Date(full.source.data.importedAt) : full?.createdAt;
    if (written && full?.updatedAt && full.updatedAt.getTime() - written.getTime() > 5000) {
      kept++;
      continue;
    }
    await Posts.updateOne({ slug: mine.slug }, { $set: { ...doc, slug: mine.slug } });
    updated++;
  }
  console.log(`posts: ${created} created, ${updated} refreshed, ${kept} left alone (edited since)`);

  /* --- the two records: inserted, never overwritten */
  for (const [collection, file] of [
    ["clubsOffice", "clubsOffice.json"],
    ["clubProjects", "clubProjects.json"],
  ] as const) {
    const rows = JSON.parse(fs.readFileSync(path.join(RECORDS, file), "utf8")) as {
      key: string;
      order: number;
      data: Record<string, unknown>;
    }[];
    let inserted = 0;
    for (const row of rows) {
      if (dry) continue;
      const res = await Records.updateOne(
        { collectionName: collection, key: row.key },
        {
          $setOnInsert: {
            collectionName: collection,
            key: row.key,
            order: row.order,
            data: row.data,
            draft: null,
            status: "published",
            publishedAt: now,
          },
        },
        { upsert: true },
      );
      inserted += res.upsertedCount;
    }
    console.log(`${collection}: ${inserted} inserted, ${rows.length - inserted} already there`);
  }

  await mongoose.disconnect();
  console.log(dry ? "\ndry run; nothing written." : "\ndone. Restart the API, then revalidate posts, clubs and cms:copy.");
}

void main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
