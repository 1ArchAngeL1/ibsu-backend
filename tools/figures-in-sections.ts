/**
 * Brings the figures in the stored sections up to the site's.
 *
 *     npx tsx tools/figures-in-sections.ts [--dry]
 *
 * The designed sections were written down on 21.12 (tools/apply-meta.ts),
 * when a figure was a number in the code with a suffix beside it: `value`
 * and `suffix: "k+"`. Since 24.12 it is one text an editor writes, "30k+",
 * kept in the page copy next to its label — `facts.companiesFigure` for
 * `facts.companies` (client: every number that counts up managed from the
 * admin). What was stored still draws right, because the page supplies what
 * the store does not hold, but its form offers a suffix nothing reads.
 *
 * So, for every stored item whose label is a copy key with a `…Figure`
 * beside it, the old number and suffix go and the figure's own text comes in
 * — or, for one the site counts (`{count}`), is left to the page. The rest
 * of the section stays exactly as its editors have it: which items there
 * are, their order, their labels. Drafts are treated the same. Running it
 * twice changes nothing the second time.
 *
 * Against the database in `MONGO_URI`, or the one the API's `.env` names.
 */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";

const BACKEND = path.resolve(__dirname, "..");
const dry = process.argv.includes("--dry");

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

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => Boolean(v) && typeof v === "object" && !Array.isArray(v);

async function main(): Promise<void> {
  const uri = setting("MONGO_URI") ?? "mongodb://127.0.0.1:27017/ibsu";
  await mongoose.connect(uri);
  console.log(`connected to ${safe(uri)}${dry ? "  (dry run; nothing written)" : ""}\n`);
  const db = mongoose.connection;

  const figures = new Map<string, { ka: string; en: string }>();
  for await (const entry of db.collection("copy").find({ path: /Figure$/ })) {
    const values = (entry.values ?? {}) as { ka?: string; en?: string };
    figures.set(String(entry.path), { ka: values.ka ?? "", en: values.en ?? "" });
  }

  /** The value with its figures brought up to date, and how many were. */
  const update = (value: unknown, seen: string[]): unknown => {
    if (Array.isArray(value)) return value.map((v) => update(v, seen));
    if (!isObj(value)) return value;
    const item = value.$o;
    if (isObj(item) && "value" in item && isObj(item.label) && typeof item.label.$copy === "string") {
      const key = `${item.label.$copy}Figure`;
      const words = figures.get(key);
      // a cell that draws its own value (StatLine): the page supplies what is not stored
      const drawn = isObj(item.value) && "$el" in item.value;
      const counted = words && /\{\w+\}/.test(`${words.ka}${words.en}`);
      if (words && (drawn || !("$copy" in (isObj(item.value) ? item.value : {})))) {
        const { value: _value, suffix: _suffix, decimals: _decimals, ...rest } = item;
        const next = drawn ? rest : { ...rest, figure: counted ? { $code: 1 } : { $copy: key, ...words } };
        seen.push(key);
        return { ...value, $o: next };
      }
    }
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, update(v, seen)]));
  };

  const records = db.collection("records");
  let changed = 0;
  for await (const record of records.find({ collectionName: "sitePages" })) {
    const set: Obj = {};
    const seen: string[] = [];
    for (const side of ["data", "draft"] as const) {
      const content = record[side] as Obj | null;
      if (!content || !Array.isArray(content.sections)) continue;
      const sections = content.sections.map((s: Obj) => (s.meta ? { ...s, meta: update(s.meta, seen) } : s));
      if (JSON.stringify(sections) !== JSON.stringify(content.sections)) set[`${side}.sections`] = sections;
    }
    if (Object.keys(set).length === 0) continue;
    changed += 1;
    console.log(`${String(record.key).padEnd(24)} ${[...new Set(seen)].join(", ")}`);
    if (!dry) await records.updateOne({ _id: record._id }, { $set: { ...set, updatedAt: new Date() } });
  }
  console.log(changed ? `\n${changed} ${changed === 1 ? "page" : "pages"} ${dry ? "would change" : "changed"}` : "nothing to change");
  await mongoose.disconnect();
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
