/**
 * Adds copy keys that exist in the seed files and not in the database.
 *
 *     npx tsx tools/add-copy.ts <path> [<path>…] [--dry] [--update]
 *
 * The counterpart of `prune-copy.ts`. When the site starts asking for a
 * new key, it goes into `seed/copy/messages.*.json` (which is what CI
 * builds against) — but re-running the seed on a live database would
 * overwrite every value editors have changed since. This inserts only the
 * keys named, and only where they are missing: an existing key is left
 * exactly as it is, whatever the seed says.
 *
 * `--update` also rewrites a key that is already here, for when the site's
 * own wording changes on purpose (10.12: /vacancies' title, its status
 * labels). It names each key it changes and what it was, so the old text
 * is in the log if an editor's version is the one that should have won.
 *
 * Exact paths, both languages from the seed files. Against `MONGO_URI`, or
 * the one the API's own `.env` names.
 *
 * The API caches the message tree in memory, so restart it afterwards
 * (`sudo systemctl restart ibsu-backend`) and then revalidate `cms:copy` —
 * otherwise the site re-fetches the cached tree and the new key renders
 * as its own path.
 */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";

const BACKEND = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const update = args.includes("--update");
const paths = args.filter((arg) => !arg.startsWith("--"));
const LOCALES = ["ka", "en"] as const;

type Tree = { [key: string]: string | Tree };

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

const safe = (uri: string) =>
  uri.replace(/\/\/([^/@]*)@/, (_m, credentials: string) => `//${credentials.split(":")[0]}:***@`);

function lookup(tree: Tree, dotted: string): string | undefined {
  let node: string | Tree | undefined = tree;
  for (const part of dotted.split(".")) {
    if (node === undefined || typeof node === "string") return undefined;
    node = node[part];
  }
  return typeof node === "string" ? node : undefined;
}

/** Same rule as the seed: `pages.<page>` is one screen, else the first segment. */
function namespaceOf(dotted: string): string {
  const parts = dotted.split(".");
  return parts[0] === "pages" && parts.length > 1 ? `pages.${parts[1]}` : parts[0];
}

async function main(): Promise<void> {
  if (paths.length === 0) {
    console.error("usage: tsx tools/add-copy.ts <path> [<path>…] [--dry]");
    process.exit(2);
  }
  const trees = Object.fromEntries(
    LOCALES.map((locale) => [
      locale,
      JSON.parse(fs.readFileSync(path.join(BACKEND, "seed", "copy", `messages.${locale}.json`), "utf8")) as Tree,
    ]),
  ) as Record<(typeof LOCALES)[number], Tree>;

  const uri = setting("MONGO_URI") ?? "mongodb://127.0.0.1:27017/ibsu";
  await mongoose.connect(uri);
  console.log(`connected to ${safe(uri)}${dry ? "  (dry run; nothing written)" : ""}\n`);
  const copy = mongoose.connection.collection("copy");

  for (const dotted of paths) {
    const values: Record<string, string> = {};
    for (const locale of LOCALES) {
      const value = lookup(trees[locale], dotted);
      if (value !== undefined) values[locale] = value;
    }
    if (Object.keys(values).length === 0) {
      console.log(`${dotted.padEnd(48)} not in the seed files; skipped`);
      continue;
    }
    const live = await copy.findOne({ path: dotted });
    if (live) {
      const same = JSON.stringify(live.values) === JSON.stringify({ ...live.values, ...values });
      if (!update || same) {
        console.log(`${dotted.padEnd(48)} already here; left alone`);
        continue;
      }
      console.log(
        `${dotted.padEnd(48)} ${dry ? "would update" : "updated"}  ${JSON.stringify(live.values)} -> ${JSON.stringify(values)}`,
      );
      if (dry) continue;
      await copy.updateOne(
        { path: dotted },
        { $set: { values: { ...live.values, ...values }, updatedAt: new Date() } },
      );
      continue;
    }
    const sample = values.ka ?? values.en ?? "";
    console.log(`${dotted.padEnd(48)} ${dry ? "would add" : "added"}  ${JSON.stringify(values)}`);
    if (dry) continue;
    const now = new Date();
    await copy.insertOne({
      path: dotted,
      namespace: namespaceOf(dotted),
      values,
      draft: null,
      placeholders: [...new Set([...sample.matchAll(/\{(\w+)[^}]*\}/g)].map((m) => m[1]))],
      multiline: sample.includes("\n") || sample.length > 120,
      createdAt: now,
      updatedAt: now,
    });
  }
  await mongoose.disconnect();
}

void main().catch((error: Error) => {
  console.error(`add-copy failed: ${error.message}`);
  process.exit(1);
});
