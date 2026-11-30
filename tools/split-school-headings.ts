/**
 * Gives each school its own section headings.
 *
 *     npx tsx tools/split-school-headings.ts [--keep-shared] [--dry]
 *
 * Run it with `--keep-shared` before the site that reads the new keys is
 * deployed, and again without it afterwards: the page live in between
 * still reads the shared ones.
 *
 * The five school pages used to read one shared set of headings —
 * `pages.schoolPages.headings.about` and its siblings — so a heading could
 * only be changed for all five at once, and on a screen apart from the
 * school being edited. The client asked for each school's titles to be
 * editable on that school's own page (30.11), so they become
 * `pages.schoolPages.items.<school>.headings.<section>`.
 *
 * Each new key starts as a copy of the shared heading as it is in this
 * database today — not as it is in the seed files, which predate the
 * editors' changes — including any unpublished draft, so nothing waiting
 * is lost. A key that already exists is left alone, so running this twice
 * does no harm. The shared keys are then deleted: the site stops reading
 * them, and a field that changes nothing is a form that lies.
 *
 * `headings.media` goes too; the Media Center block that read it was
 * dropped on 26.11 and the key was left behind.
 *
 * Against the database in `MONGO_URI`, or the one the API's own `.env` names.
 */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";

const BACKEND = path.resolve(__dirname, "..");
const dry = process.argv.includes("--dry");
const keepShared = process.argv.includes("--keep-shared");

const NS = "pages.schoolPages";
const SCHOOLS = ["business", "computing", "eduhum", "law", "medicine"] as const;
const SECTIONS = ["about", "programmes", "life", "careers", "international", "faculty", "news"];
/** Only Education has a student journal. */
const EXTRA: Partial<Record<(typeof SCHOOLS)[number], string[]>> = { eduhum: ["journal"] };
const ORPHANS = ["headings.media"];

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

function safe(uri: string): string {
  return uri.replace(/\/\/([^/@]*)@/, (_m, credentials: string) => `//${credentials.split(":")[0]}:***@`);
}

async function revalidate(): Promise<void> {
  const url = setting("SITE_REVALIDATE_URL") ?? "http://localhost:3000/api/revalidate";
  const secret = setting("REVALIDATE_SECRET");
  if (!secret) {
    console.log("\nno REVALIDATE_SECRET here; ask the site for cms:copy yourself.");
    return;
  }
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-revalidate-secret": secret },
      body: JSON.stringify({ tags: ["cms:copy"] }),
      signal: AbortSignal.timeout(5000),
    });
    console.log(response.ok ? "\nrevalidated cms:copy" : `\nthe site refused the revalidation (${response.status}).`);
  } catch (error) {
    console.log(`\ncould not reach ${url} to revalidate: ${(error as Error).message}`);
  }
}

async function main(): Promise<void> {
  const uri = setting("MONGO_URI") ?? "mongodb://127.0.0.1:27017/ibsu";
  await mongoose.connect(uri);
  console.log(`connected to ${safe(uri)}${dry ? "  (dry run; nothing written)" : ""}\n`);
  const copy = mongoose.connection.collection("copy");

  const used = new Set<string>();
  let created = 0;

  for (const school of SCHOOLS) {
    for (const section of [...SECTIONS, ...(EXTRA[school] ?? [])]) {
      const target = `${NS}.items.${school}.headings.${section}`;
      if (await copy.findOne({ path: target })) {
        console.log(`${target.padEnd(58)} already here`);
        continue;
      }
      const sharedPath = `${NS}.headings.${section}`;
      const shared = await copy.findOne({ path: sharedPath });
      if (!shared) throw new Error(`neither ${target} nor ${sharedPath} exists; nothing to copy from`);
      used.add(sharedPath);
      console.log(`${target.padEnd(58)} ${dry ? "would create" : "created"}  ${JSON.stringify(shared.values)}`);
      created += 1;
      if (dry) continue;
      const now = new Date();
      await copy.insertOne({
        path: target,
        namespace: NS,
        values: shared.values,
        draft: shared.draft ?? null,
        placeholders: shared.placeholders ?? [],
        multiline: shared.multiline ?? false,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  const doomed = [...SECTIONS, "journal"].map((s) => `${NS}.headings.${s}`).concat(ORPHANS.map((o) => `${NS}.${o}`));
  let deleted = 0;
  for (const docPath of keepShared ? [] : doomed) {
    const entry = await copy.findOne({ path: docPath });
    if (!entry) continue;
    console.log(`${docPath.padEnd(58)} ${dry ? "would delete" : "deleted"}  ${JSON.stringify(entry.values)}`);
    if (dry) continue;
    await copy.deleteOne({ _id: entry._id });
    deleted += 1;
  }

  await mongoose.disconnect();
  if (dry) return console.log("\ndry run; nothing written.");
  if (created + deleted > 0) await revalidate();
  else console.log("\nnothing changed.");
}

void main().catch((error: Error) => {
  console.error(`split-school-headings failed: ${error.message}`);
  process.exit(1);
});
