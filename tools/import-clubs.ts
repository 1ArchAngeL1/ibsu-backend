/**
 * Loads the real student clubs into the `clubs` collection.
 *
 *     set -a; source .env; set +a
 *     npx tsx tools/import-clubs.ts [--dry]
 *
 * The site's /student/life page was built with the prototype's nine sample
 * clubs. The real register lives on clubs.ibsu.edu.ge, the university's
 * separate clubs portal that ibsu.edu.ge links out to, and was read into
 * `seed/clubs-portal/clubs.json` on 30.11.2026 — every field the portal
 * gives a club (see the README beside it).
 *
 * For each club this:
 *   - copies its logo off the portal into our bucket, as WebP under
 *     `clubs/<slug>.webp`, and records it in the media library (folder
 *     `clubs`), so the site stops depending on the portal's server;
 *   - upserts the record, published, keyed by its slug.
 * Then it archives the prototype's samples — archived, not deleted, so an
 * editor can restore one from its history if it turns out to be real.
 *
 * Re-runnable. A logo already in the library is not uploaded twice, and a
 * record an editor has since changed keeps the editor's text: a re-run
 * only fills in fields that are missing, and never touches a draft.
 *
 * Writes go straight to Mongo, so restart the API afterwards — it caches
 * what it serves — and the tool then asks the site to revalidate `clubs`.
 */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import sharp from "sharp";
import { HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { MediaAssetSchema } from "../src/schemas/media-asset.schema";
import { ContentRecordSchema } from "../src/schemas/content-record.schema";
import { env, publicUrl, r2 } from "./wp-common";

const BACKEND = path.resolve(__dirname, "..");
const SOURCE = path.join(BACKEND, "seed", "clubs-portal", "clubs.json");
const dry = process.argv.includes("--dry");

/** The prototype's sample clubs, which the real ones replace. */
const SAMPLES = ["debate", "language", "business", "tech", "drama", "volunteers", "media", "mun", "eco"];

interface PortalClub {
  sourceId: number;
  sourceUrl: string;
  id: string;
  name: Record<"ka" | "en", string>;
  category: Record<"ka" | "en", string>;
  body: Record<"ka" | "en", string>;
  president: Record<"ka" | "en", string>;
  email: string;
  charterUrl: string | null;
  registrationUrl: string | null;
  logoUrl: string | null;
  icon: string;
  accent: string;
}

async function fetchImage(url: string): Promise<Buffer | null> {
  const res = await fetch(url, {
    headers: { "user-agent": "Mozilla/5.0 (ibsu-site import)" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) return null;
  return Buffer.from(await res.arrayBuffer());
}

async function revalidate(): Promise<void> {
  const url = process.env.SITE_REVALIDATE_URL;
  const secret = process.env.REVALIDATE_SECRET;
  if (!url || !secret) {
    console.log("\nno SITE_REVALIDATE_URL / REVALIDATE_SECRET; revalidate `clubs` yourself.");
    return;
  }
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-revalidate-secret": secret },
      body: JSON.stringify({ tags: ["cms:clubs", "clubs"] }),
      signal: AbortSignal.timeout(5000),
    });
    console.log(response.ok ? "\nrevalidated clubs" : `\nthe site refused the revalidation (${response.status}).`);
  } catch (error) {
    console.log(`\ncould not reach ${url}: ${(error as Error).message}`);
  }
}

async function main(): Promise<void> {
  const clubs = JSON.parse(fs.readFileSync(SOURCE, "utf8")) as PortalClub[];
  await mongoose.connect(env("MONGO_URI"));
  const Media = mongoose.model("MediaAsset", MediaAssetSchema);
  const Records = mongoose.model("ContentRecord", ContentRecordSchema);
  const bucket = dry ? null : r2();
  const now = new Date();

  for (const [order, club] of clubs.entries()) {
    /* ---------------------------------------------------------- the logo */
    let logo: string | null = null;
    if (club.logoUrl) {
      const key = `clubs/${club.id}.webp`;
      const known = (await Media.findOne({ key }).lean()) as { path: string } | null;
      if (known) {
        logo = known.path;
      } else if (dry) {
        logo = `(would upload ${key})`;
      } else {
        const original = await fetchImage(club.logoUrl);
        if (!original) {
          console.log(`  ${club.id}: could not fetch ${club.logoUrl}; no logo`);
        } else {
          const image = sharp(original, { failOn: "error" });
          const info = await image.metadata();
          const webp = await image.webp({ quality: 90 }).toBuffer();
          const { client, bucket: name, publicBase } = bucket!;
          let there = false;
          try {
            await client.send(new HeadObjectCommand({ Bucket: name, Key: key }));
            there = true;
          } catch {
            // not uploaded yet, the normal case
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
          logo = publicUrl(publicBase, key);
          await Media.create({
            path: logo,
            key,
            source: "r2",
            originalName: path.basename(new URL(club.logoUrl).pathname),
            mime: "image/webp",
            bytes: webp.length,
            width: info.width,
            height: info.height,
            alt: { ka: `${club.name.ka} — ლოგო`, en: `${club.name.en} logo` },
            caption: {},
            folder: "clubs",
            tags: ["clubs", "logo"],
            variants: [],
          });
        }
      }
    }

    /* -------------------------------------------------------- the record */
    const data: Record<string, unknown> = {
      id: club.id,
      name: club.name,
      category: club.category,
      body: club.body,
      logo,
      president: club.president,
      email: club.email,
      registrationUrl: club.registrationUrl ?? "",
      charterUrl: club.charterUrl ?? "",
      meets: { ka: "", en: "" },
      members: null,
      icon: club.icon,
      accent: club.accent,
      sourceUrl: club.sourceUrl,
    };

    const existing = (await Records.findOne({ collectionName: "clubs", key: club.id }).lean()) as {
      data: Record<string, unknown> | null;
    } | null;
    // an editor's text wins over the import's: fill in only what is missing
    const merged = existing?.data ? { ...data, ...existing.data } : data;
    if (existing?.data && !existing.data.logo && logo) merged.logo = logo;

    console.log(
      `${existing ? "update" : "create"}  ${club.id.padEnd(20)} ${club.name.ka}  logo: ${logo ? "yes" : "no"}`,
    );
    if (dry) continue;
    await Records.updateOne(
      { collectionName: "clubs", key: club.id },
      {
        $set: { collectionName: "clubs", key: club.id, order, data: merged, status: "published" },
        $setOnInsert: { draft: null, publishedAt: now },
      },
      { upsert: true },
    );
  }

  /* ------------------------------------------------- the samples go */
  for (const key of SAMPLES) {
    const sample = (await Records.findOne({ collectionName: "clubs", key }).lean()) as {
      status: string;
      data: unknown;
      draft: unknown;
    } | null;
    if (!sample || sample.status === "archived") continue;
    console.log(`archive ${key} (prototype sample)`);
    if (dry) continue;
    await Records.updateOne(
      { collectionName: "clubs", key },
      { $set: { status: "archived", draft: sample.draft ?? sample.data } },
    );
  }

  await mongoose.disconnect();
  if (dry) return console.log("\ndry run; nothing written.");
  await revalidate();
}

void main().catch((error: Error) => {
  console.error(`import-clubs failed: ${error.message}`);
  process.exit(1);
});
