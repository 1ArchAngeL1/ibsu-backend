/**
 * Each migrated vacancy's last date, status and kind, as the old site's
 * own /vacancy/ list shows them.
 *
 *     npx tsx tools/apply-vacancy-meta.ts [--dry]
 *
 * The importer (import-wp-types.ts) could not carry these: the old site
 * keeps them in fields its REST API does not publish, so every vacancy came
 * across "open", "academic" and with no deadline — and /vacancies showed
 * 36 open competitions, the newest of them closed for weeks. The list
 * pages do print them ("მიმდინარე" / "დასრულებული", "ბოლო თარიღი:
 * 20.12.2026"), and `seed/wp/vacancy-meta.json` is what they said on
 * 10.12.2026, matched to the records by the old URL each one keeps in
 * `source`. The kind (academic / administrative / internship) is not on the
 * old site at all; it was read off each title, and is written down in the
 * file so it can be checked.
 *
 * Only a record whose deadline is still empty is touched — the importer's
 * default. One an editor has given a date has been looked at by somebody,
 * and is left exactly as they left it. Running it twice changes nothing.
 *
 * Against `MONGO_URI`, or the one the API's own `.env` names.
 */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";

const BACKEND = path.resolve(__dirname, "..");
const dry = process.argv.includes("--dry");

interface Meta {
  source: string;
  title: string;
  status: "open" | "closed";
  deadline: string;
  category: "academic" | "admin" | "intern";
}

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

/** The old URL as one string whatever its percent-encoding and slash. */
function norm(url: string): string {
  let out = url.trim();
  try {
    out = decodeURIComponent(out);
  } catch {
    // a stray `%` — compare it as written
  }
  return out.replace(/\/+$/, "").toLowerCase();
}

async function revalidate(): Promise<void> {
  const url = setting("SITE_REVALIDATE_URL") ?? "http://localhost:3000/api/revalidate";
  const secret = setting("REVALIDATE_SECRET");
  if (!secret) {
    console.log("\nno REVALIDATE_SECRET here; ask the site for cms:vacancies yourself.");
    return;
  }
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-revalidate-secret": secret },
      body: JSON.stringify({ tags: ["cms:vacancies"] }),
      signal: AbortSignal.timeout(5000),
    });
    console.log(response.ok ? "\nrevalidated cms:vacancies" : `\nthe site refused the revalidation (${response.status})`);
  } catch (error) {
    console.log(`\ncould not reach ${url} to revalidate: ${(error as Error).message}`);
  }
}

async function main(): Promise<void> {
  const meta = JSON.parse(
    fs.readFileSync(path.join(BACKEND, "seed", "wp", "vacancy-meta.json"), "utf8"),
  ) as Meta[];
  const bySource = new Map(meta.map((m) => [norm(m.source), m]));

  const uri = setting("MONGO_URI") ?? "mongodb://127.0.0.1:27017/ibsu";
  await mongoose.connect(uri);
  console.log(`connected to ${safe(uri)}${dry ? "  (dry run; nothing written)" : ""}\n`);
  const records = mongoose.connection.collection("records");

  const rows = await records.find({ collectionName: "vacancies", "data.source": { $type: "string" } }).toArray();
  let written = 0;
  const seen = new Set<string>();
  for (const row of rows) {
    const data = row.data as Record<string, unknown>;
    const found = bySource.get(norm(String(data.source)));
    const title = String((data.text as { ka?: { title?: string } })?.ka?.title ?? row.key).slice(0, 56);
    if (!found) {
      console.log(`${String(row.key).padEnd(10)} not on the old site's list; left alone  ${title}`);
      continue;
    }
    seen.add(norm(found.source));
    if (data.deadline) {
      console.log(`${String(row.key).padEnd(10)} has a deadline already; left alone  ${title}`);
      continue;
    }
    console.log(
      `${String(row.key).padEnd(10)} ${found.status.padEnd(6)} ${found.category.padEnd(8)} ${found.deadline}  ${title}`,
    );
    if (dry) continue;
    written += 1;
    await records.updateOne(
      { _id: row._id },
      {
        $set: {
          "data.deadline": found.deadline,
          "data.status": found.status,
          "data.category": found.category,
          updatedAt: new Date(),
        },
      },
    );
  }
  const missing = meta.filter((m) => !seen.has(norm(m.source)));
  if (missing.length) {
    console.log(`\n${missing.length} on the old site's list with no record here (import them first):`);
    for (const m of missing) console.log(`  ${m.deadline}  ${m.title}`);
  }

  await mongoose.disconnect();
  if (dry) console.log("\ndry run; nothing written.");
  else if (written > 0) await revalidate();
  else console.log("\nnothing changed.");
}

void main().catch((error: Error) => {
  console.error(`apply-vacancy-meta failed: ${error.message}`);
  process.exit(1);
});
