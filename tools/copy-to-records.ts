/**
 * Moves content the website used to draw from Page copy and component
 * constants into records an editor can change (the home page's stories and
 * bands — see tools/home-page-plans.ts).
 *
 *     npx tsx tools/copy-to-records.ts [<collection>…] [--dry]
 *     npx tsx tools/copy-to-records.ts --seed        rewrite seed/records from seed/copy
 *     npx tsx tools/copy-to-records.ts --paths       the copy paths the plans read, for prune-copy
 *
 * Against the database in `MONGO_URI`, or the one the API's own `.env`
 * names. It reads that database's own copy — published words, not drafts —
 * so whatever an editor changed there comes across, not the repo's seed.
 *
 * A record that is already there is left alone: running it twice, or after
 * an editor has started on the new screen, changes nothing. Then it asks
 * the website to drop the collections' caches, as publishing would.
 *
 * Afterwards, once the website that reads the records is deployed:
 *
 *     npx tsx tools/prune-copy.ts $(npx tsx tools/copy-to-records.ts --paths)
 */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import { COLLECTIONS } from "../src/content-model/catalogue";
import { PLANS, type CopyReader, type L, type Plan } from "./home-page-plans";

const BACKEND = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const names = args.filter((arg) => !arg.startsWith("--"));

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

/** The URI with its password taken out, for printing. */
function safe(uri: string): string {
  return uri.replace(/\/\/([^/@]*)@/, (_m, credentials: string) => `//${credentials.split(":")[0]}:***@`);
}

function chosen(): Plan[] {
  if (names.length === 0) return PLANS;
  const unknown = names.filter((name) => !PLANS.some((plan) => plan.collection === name));
  if (unknown.length) {
    console.error(`no plan for ${unknown.join(", ")}; plans: ${PLANS.map((p) => p.collection).join(", ")}`);
    process.exit(2);
  }
  return PLANS.filter((plan) => names.includes(plan.collection));
}

function declared(plan: Plan) {
  const collection = COLLECTIONS.find((c) => c.name === plan.collection);
  if (!collection) {
    console.error(`the content model has no collection called '${plan.collection}'`);
    process.exit(2);
  }
  return collection;
}

/** A reader over a flat path → { ka, en } map, loud about a path it lacks. */
function reader(values: Map<string, L>): CopyReader {
  return (copyPath) => {
    const value = values.get(copyPath);
    if (!value) throw new Error(`the copy has no ${copyPath}`);
    return { ka: value.ka ?? "", en: value.en ?? "" };
  };
}

/** seed/copy/messages.<locale>.json, flattened to paths. */
function seedCopy(): Map<string, L> {
  const out = new Map<string, L>();
  for (const locale of ["ka", "en"] as const) {
    const tree = JSON.parse(
      fs.readFileSync(path.join(BACKEND, "seed", "copy", `messages.${locale}.json`), "utf8"),
    ) as Record<string, unknown>;
    const walk = (node: unknown, trail: string[]) => {
      if (typeof node === "string") {
        const key = trail.join(".");
        const row = out.get(key) ?? { ka: "", en: "" };
        row[locale] = node;
        out.set(key, row);
        return;
      }
      if (node && typeof node === "object") {
        for (const [k, v] of Object.entries(node)) walk(v, [...trail, k]);
      }
    };
    walk(tree, []);
  }
  return out;
}

async function revalidate(collections: string[]): Promise<void> {
  const url = setting("SITE_REVALIDATE_URL") ?? "http://localhost:3000/api/revalidate";
  const secret = setting("REVALIDATE_SECRET");
  const tags = collections.map((c) => `cms:${c}`);
  if (!secret) {
    console.log(`\nno REVALIDATE_SECRET here; ask the site for ${tags.join(", ")} yourself.`);
    return;
  }
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-revalidate-secret": secret },
      body: JSON.stringify({ tags }),
      signal: AbortSignal.timeout(5000),
    });
    console.log(
      response.ok
        ? `\nrevalidated ${tags.join(", ")}`
        : `\nthe site refused the revalidation (${response.status}); ask it for ${tags.join(", ")} yourself.`,
    );
  } catch (error) {
    console.log(`\ncould not reach ${url} (${(error as Error).message}); ask it for ${tags.join(", ")} yourself.`);
  }
}

async function main(): Promise<void> {
  const plans = chosen();

  if (args.includes("--paths")) {
    console.log(plans.flatMap((plan) => plan.copyPaths).join(" "));
    return;
  }

  if (args.includes("--seed")) {
    const copy = reader(seedCopy());
    for (const plan of plans) {
      declared(plan);
      const file = path.join(BACKEND, "seed", "records", `${plan.collection}.json`);
      fs.writeFileSync(file, `${JSON.stringify(plan.build(copy), null, 2)}\n`);
      console.log(`wrote seed/records/${plan.collection}.json`);
    }
    return;
  }

  const uri = setting("MONGO_URI") ?? "mongodb://127.0.0.1:27017/ibsu";
  await mongoose.connect(uri);
  console.log(`connected to ${safe(uri)}${dry ? "  (dry run; nothing written)" : ""}\n`);

  const db = mongoose.connection;
  const live = new Map<string, L>();
  const rows = await db
    .collection<{ path: string; values: L }>("copy")
    .find({}, { projection: { path: 1, values: 1 } })
    .toArray();
  for (const row of rows) live.set(row.path, row.values);
  // A path the live copy lost (pruned by hand) falls back to the seed's words.
  const seeded = seedCopy();
  const copy: CopyReader = (copyPath) => reader(live.has(copyPath) ? live : seeded)(copyPath);

  const records = db.collection("records");
  const touched: string[] = [];
  const now = new Date();

  for (const plan of plans) {
    declared(plan);
    for (const record of plan.build(copy)) {
      const exists = await records.findOne({ collectionName: plan.collection, key: record.key });
      console.log(`${plan.collection.padEnd(22)} ${record.key.padEnd(20)} ${exists ? "already there" : "added"}`);
      if (exists || dry) continue;
      await records.insertOne({
        collectionName: plan.collection,
        key: record.key,
        order: record.order,
        data: record.data,
        draft: null,
        status: "published",
        publishedAt: now,
        createdAt: now,
        updatedAt: now,
      });
      if (!touched.includes(plan.collection)) touched.push(plan.collection);
    }
  }

  await mongoose.disconnect();
  if (dry) {
    console.log("\ndry run; nothing written.");
    return;
  }
  if (touched.length) await revalidate(touched);
  else console.log("\nnothing new, so nothing to revalidate.");
}

void main().catch((error: Error) => {
  console.error(`copy-to-records failed: ${error.message}`);
  process.exit(1);
});
