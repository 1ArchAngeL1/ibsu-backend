/**
 * Folds a programme's four homes into its one record (9.12).
 *
 *     npx tsx tools/migrate-programmes.ts [--dry]      the database in MONGO_URI / .env
 *     npx tsx tools/migrate-programmes.ts --seed       seed/records/programmes.json instead
 *
 * Before, a programme was:
 *   - its catalogue row in `programmes` (English name, level, school, …),
 *     keyed "0", "1", … and named on the site by a slug worked out from the
 *     English name;
 *   - its page in `programmeDetails`, keyed "level/slug";
 *   - its names as the site shows them, in the page copy, `programmes.<slug>`;
 *   - its fee in `tuitionSchools`, found through `programmeTuition`, which
 *     joined the fee table's short English name to "level/slug";
 *   - and, for a bachelor's, the subjects in `electiveSubjects` that list
 *     its slug.
 * The master's fees were none of these: a table in the website's repo
 * (src/data/mastersAdmission.ts), copied from ibsu.edu.ge.
 *
 * After, it is one `programmes` record, keyed "<level>.<slug>", with all of
 * it as fields (see the `programmes` patch in the content model). The
 * master's page's own text goes into the `mastersPage` singleton, from
 * seed/records/mastersPage.json.
 *
 * Records that already have a `slug` are left alone, so running it twice
 * changes nothing the second time. The old collections' records are not
 * deleted; the content model just stops offering them.
 */
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";

const BACKEND = path.resolve(__dirname, "..");
const SEED = path.join(BACKEND, "seed");
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const seedMode = args.includes("--seed");

type Row = Record<string, unknown>;
type L = { ka?: string; en?: string };

interface Inputs {
  programmes: { key: string; order: number; data: Row; draft?: Row | null }[];
  details: Row[];
  refs: Row[];
  tuition: Row[];
  subjects: Row[];
  names: { ka: Record<string, string>; en: Record<string, string> };
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[—–]/g, "-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** The bundle wrote dates as DD.MM.YYYY; the model's date field is ISO. */
const toIso = (d: unknown): string | null => {
  if (typeof d !== "string" || !d.trim()) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(d.trim())) return d.trim();
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(d.trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

/**
 * The master's fees, as ibsu.edu.ge/programs/masters' "Tuition fees" tab
 * listed them on 8.12 (src/data/mastersAdmission.ts, MASTERS_FEES).
 *
 * The Georgian page's figures. The English page gave different ones for
 * the English-taught business (4590 GEL) and EHSS (2900 GEL) programmes;
 * one record holds one fee per teaching language, so the Georgian page —
 * the site's own language, and the one the office maintains — wins, and the
 * English-taught fee is there to correct in the admin if the English page
 * was the right one.
 */
const INTERNATIONAL_NOTE = { ka: "გრანტი $1000-მდე", en: "Scholarship up to $1000" };
const MASTER_FEES: Record<string, { gel: number; usd: number | null }> = {
  "business-administration-management": { gel: 3700, usd: 4900 },
  "business-administration-marketing": { gel: 3700, usd: 4900 },
  "business-administration-finance": { gel: 3700, usd: 4900 },
  "computer-science": { gel: 3700, usd: 4900 },
  "management-information-technologies": { gel: 7200, usd: 4900 },
  "us-foreign-affairs": { gel: 3700, usd: 4900 },
  "international-relations": { gel: 3700, usd: 4900 },
  "educational-administration": { gel: 3700, usd: 4900 },
  "digital-media-communication": { gel: 3700, usd: null },
  law: { gel: 3700, usd: null },
};

function transform(input: Inputs, data: Row): Row {
  if (typeof data.slug === "string" && data.slug) return data;

  const level = String(data.lvl);
  const oldName = String(data.name);
  const slug = slugify(oldName);
  const firstCycle = level === "bachelor" || level === "medical";

  const detail = input.details.find((d) => d.programmeKey === `${level}/${slug}`);

  // the fee row this programme was joined to, and its school's row list
  const ref = input.refs.find((r) => r.level === level && r.slug === slug);
  const feeRow = ref
    ? input.tuition
        .flatMap((school) => (school.rows as Row[]) ?? [])
        .find((row) => row.en === ref.programmeKey)
    : undefined;

  const name = { ka: input.names.ka[slug] ?? null, en: input.names.en[slug] ?? oldName };

  let fees: Row | null = null;
  let shortName: L | null = null;
  let years: number | null = null;
  if (feeRow) {
    fees = {
      gel: (feeRow.gel as number | null) ?? null,
      gelEnglish: null,
      usd: (feeRow.usd as number | null) ?? null,
      usdNote: null,
      unconfirmed: feeRow.unconfirmed === true ? true : null,
    };
    years = typeof feeRow.years === "number" ? feeRow.years : null;
    if (feeRow.en !== name.en || feeRow.ka !== name.ka) {
      shortName = { ka: String(feeRow.ka), en: String(feeRow.en) };
    }
  } else if (level === "master" && MASTER_FEES[slug]) {
    const f = MASTER_FEES[slug];
    fees = {
      gel: f.gel,
      gelEnglish: null,
      usd: f.usd,
      usdNote: f.usd ? INTERNATIONAL_NOTE : null,
      unconfirmed: null,
    };
  }

  const examSubjects = firstCycle
    ? input.subjects
        .filter((s) => Array.isArray(s.programmes) && (s.programmes as string[]).includes(slug))
        .map((s) => String(s.key))
    : [];

  return {
    name: name.en,
    nameKa: name.ka,
    slug,
    lvl: level,
    school: data.school,
    langs: taughtIn(data, detail),
    isNew: data.isNew === true,
    acc: toIso(data.acc),
    fees,
    shortName,
    years,
    ects: null,
    qualification: null,
    examSubjects: examSubjects.length ? examSubjects : null,
    image: null,
    variants: (detail?.variants as unknown[] | undefined) ?? null,
  };
}

/**
 * The languages it is taught in: its old-site pages' where it has them,
 * else the catalogue's. The two disagree on two master's programmes —
 * Management (the catalogue: both; the old site: English only) and
 * Educational Administration (Georgian; both) — and the old site's fee
 * table agrees with its pages on both counts. The fee tables are built
 * from this field now, so it has to be the right one.
 */
function taughtIn(data: Row, detail: Row | undefined): string[] {
  const fromPages = Array.isArray(detail?.variants)
    ? (detail.variants as Row[]).map((v) => String(v.lang))
    : [];
  const fromCatalogue = ((data.langs as string[]) ?? []).map((l) => (l === "ge" ? "ka" : l));
  const langs = fromPages.length ? fromPages : fromCatalogue;
  return (["ka", "en"] as const).filter((l) => langs.includes(l));
}

const keyOf = (data: Row) => `${data.lvl}.${data.slug}`;

function describe(before: Row, after: Row): string {
  const fees = after.fees as Row | null;
  const fee = fees ? `${fees.gel ?? "–"} GEL / ${fees.usd ?? "–"} USD` : "no fee";
  const variants = Array.isArray(after.variants) ? after.variants.length : 0;
  const subjects = Array.isArray(after.examSubjects) ? after.examSubjects.join(",") : "";
  return `${String(keyOf(after)).padEnd(52)} ${String(after.nameKa ?? "(no ka name)").slice(0, 28).padEnd(28)}  ${fee.padEnd(22)} ${variants} page(s) ${subjects}${before.slug ? "  (already migrated)" : ""}`;
}

/* ---------------------------------------------------------------- seed */

function readSeed(name: string): { key: string; order: number; data: Row }[] {
  return JSON.parse(fs.readFileSync(path.join(SEED, "records", `${name}.json`), "utf8"));
}

function seedNames(locale: "ka" | "en"): Record<string, string> {
  const messages = JSON.parse(fs.readFileSync(path.join(SEED, "copy", `messages.${locale}.json`), "utf8"));
  return (messages.programmes as Record<string, string>) ?? {};
}

function runSeed(): void {
  const input: Inputs = {
    programmes: readSeed("programmes"),
    details: readSeed("programmeDetails").map((r) => r.data),
    refs: readSeed("programmeTuition").map((r) => r.data),
    tuition: readSeed("tuitionSchools").map((r) => r.data),
    subjects: readSeed("electiveSubjects").map((r) => r.data),
    names: { ka: seedNames("ka"), en: seedNames("en") },
  };
  const out = input.programmes.map((record, order) => {
    const data = transform(input, record.data);
    console.log(describe(record.data, data));
    return { key: keyOf(data), order, data };
  });
  if (dry) return console.log("\ndry run; nothing written.");
  fs.writeFileSync(path.join(SEED, "records", "programmes.json"), JSON.stringify(out, null, 2) + "\n");

  // the subjects keep their order; which programmes each opens is on the programme now
  const subjects = readSeed("electiveSubjects").map((r) => ({ ...r, data: { key: r.data.key } }));
  fs.writeFileSync(path.join(SEED, "records", "electiveSubjects.json"), JSON.stringify(subjects, null, 2) + "\n");

  // the names are the programmes' now, not page copy
  for (const locale of ["ka", "en"] as const) {
    const file = path.join(SEED, "copy", `messages.${locale}.json`);
    const messages = JSON.parse(fs.readFileSync(file, "utf8"));
    delete messages.programmes;
    fs.writeFileSync(file, JSON.stringify(messages, null, 2) + "\n");
  }
  console.log(`\nwrote seed/records/programmes.json (${out.length}), electiveSubjects.json, and dropped programmes.* from seed/copy`);
}

/* ------------------------------------------------------------- database */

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

async function revalidate(tags: string[]): Promise<void> {
  const url = setting("SITE_REVALIDATE_URL") ?? "http://localhost:3000/api/revalidate";
  const secret = setting("REVALIDATE_SECRET");
  if (!secret) return console.log(`\nno REVALIDATE_SECRET here; ask the site for ${tags.join(", ")} yourself.`);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-revalidate-secret": secret },
      body: JSON.stringify({ tags }),
      signal: AbortSignal.timeout(5000),
    });
    console.log(response.ok ? `\nrevalidated ${tags.join(", ")}` : `\nthe site refused the revalidation (${response.status})`);
  } catch (error) {
    console.log(`\ncould not reach ${url} to revalidate: ${(error as Error).message}`);
  }
}

async function runDatabase(): Promise<void> {
  const uri = setting("MONGO_URI") ?? "mongodb://127.0.0.1:27017/ibsu";
  await mongoose.connect(uri);
  console.log(`connected${dry ? "  (dry run; nothing written)" : ""}\n`);
  const db = mongoose.connection.db!;
  const records = db.collection("records");
  const published = async (name: string) =>
    (await records.find({ collectionName: name }).sort({ order: 1 }).toArray())
      .map((r) => r.data as Row | null)
      .filter((d): d is Row => !!d);

  const copy = await db.collection("copy").find({ namespace: "programmes" }).toArray();
  const names = { ka: {} as Record<string, string>, en: {} as Record<string, string> };
  for (const entry of copy) {
    const slug = String(entry.path).slice("programmes.".length);
    const values = (entry.values ?? {}) as L;
    if (values.ka) names.ka[slug] = values.ka;
    if (values.en) names.en[slug] = values.en;
  }

  const input: Inputs = {
    programmes: (await records.find({ collectionName: "programmes" }).sort({ order: 1 }).toArray()).map(
      (r) => ({ key: r.key as string, order: r.order as number, data: r.data as Row, draft: r.draft as Row | null }),
    ),
    details: await published("programmeDetails"),
    refs: await published("programmeTuition"),
    tuition: await published("tuitionSchools"),
    subjects: await published("electiveSubjects"),
    names,
  };

  let changed = 0;
  for (const record of input.programmes) {
    if (!record.data) continue;
    const data = transform(input, record.data);
    const draft = record.draft ? transform(input, record.draft) : null;
    console.log(describe(record.data, data));
    if (dry || record.data.slug) continue;
    const key = keyOf(data);
    changed += 1;
    await records.updateOne(
      { collectionName: "programmes", key: record.key },
      { $set: { key, data, draft, updatedAt: new Date() } },
    );
    // the record's history follows it to its new key
    await db
      .collection("revisions")
      .updateMany({ scope: "programmes", target: record.key }, { $set: { target: key } });
  }

  // the master's page's own text, if it is not there yet
  const masters = readSeed("mastersPage")[0];
  const hasMasters = await records.findOne({ collectionName: "mastersPage" });
  console.log(`\nmastersPage: ${hasMasters ? "already there" : "added"}`);
  if (!dry && !hasMasters) {
    const now = new Date();
    await records.insertOne({
      collectionName: "mastersPage",
      key: masters.key,
      order: 0,
      data: masters.data,
      draft: null,
      status: "published",
      publishedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  }

  console.log(`copy: ${copy.length} programmes.* names ${dry ? "would be" : ""} moved onto the records and removed`);
  if (!dry && changed > 0) {
    await db.collection("copy").deleteMany({ namespace: "programmes" });
  }

  await mongoose.disconnect();
  if (dry) return console.log("\ndry run; nothing written.");
  console.log(`\n${changed} programme(s) migrated`);
  await revalidate(["cms:programmes", "cms:mastersPage", "cms:electiveSubjects", "cms:copy"]);
}

if (seedMode) runSeed();
else
  void runDatabase().catch((error: Error) => {
    console.error(`migrate-programmes failed: ${error.message}`);
    process.exit(1);
  });
