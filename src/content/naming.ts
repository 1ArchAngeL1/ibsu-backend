import slugify from "slugify";
import type { CollectionDef, FieldDef } from "../content-model/types";
import { isSystemName } from "../content-model/types";

type Row = Record<string, unknown>;

/**
 * What a new record is called by the system (24.12, client: "key and id
 * should not be mandatory fields … normal people can't do it").
 *
 * Every record has a key, and most repeat it in a field of their own — the
 * `id` or `slug` an address on the site is built from. Nobody has to think
 * of either now: both come from the title, in Latin letters, the way a
 * post's address always has.
 */

/** `ღია კარის დღე 2027` → `ghia-karis-dghe-2027`, cut at a word. */
export function nameFrom(text: string, longest = 60): string {
  const whole = slugify(text, { lower: true, strict: true }).replace(/^-+|-+$/g, "");
  if (whole.length <= longest) return whole;
  const cut = whole.slice(0, longest + 1);
  return cut.slice(0, cut.lastIndexOf("-") > 20 ? cut.lastIndexOf("-") : longest);
}

const text = (value: unknown): string => {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const row = value as Row;
    // English first: its letters are the address's own
    for (const key of ["en", "ka", "ge"]) if (typeof row[key] === "string" && (row[key] as string).trim()) return (row[key] as string).trim();
  }
  return "";
};

/** The first of these names an item says, however deep its languages put it. */
function titleOf(row: Row, names: string[]): string {
  for (const name of names) {
    const here = text(row[name]) || text(row[`${name}_en`]) || text(row[`${name}_ge`]) || text(row[`${name}ka`]);
    if (here) return here;
  }
  // a vacancy's words sit one level down, a language at a time
  const inside = row.text as Row | undefined;
  if (inside && typeof inside === "object") {
    for (const locale of ["en", "ka"]) {
      const found = titleOf((inside[locale] ?? {}) as Row, names);
      if (found) return found;
    }
  }
  return "";
}

/**
 * What a record is called in the admin's lists: its title, in Georgian where
 * it has one — wherever its collection keeps it, a vacancy's inside its two
 * languages, a club's in `name_ge` beside `name_en`.
 */
export function titleIn(collection: CollectionDef | undefined, data: Row): string {
  if (!collection) return "";
  const field = collection.fields.find((f) => f.name === collection.titleField);
  const say = (value: unknown): string => {
    if (typeof value === "string") return value.trim();
    if (typeof value === "number") return String(value);
    if (value && typeof value === "object") for (const key of ["ka", "ge", "en"]) {
      const word = (value as Row)[key];
      if (typeof word === "string" && word.trim()) return word.trim();
    }
    return "";
  };
  if (field?.siblings) return say(data[field.siblings.ka]) || say(data[field.siblings.en]);
  if (field) return say(data[field.name]);
  const inside = data.text as Row | undefined;
  return ["ka", "en"].map((l) => say(((inside?.[l] ?? {}) as Row)[collection.titleField])).find(Boolean) ?? "";
}

/** A key for a record nobody named, before it is checked against the others. */
export function keyFor(collection: CollectionDef, data: Row): string {
  // the school a card belongs to, the year of an issue: what it is about is its name
  const field = collection.fields.find((f) => f.name === collection.keyField);
  if (field && !field.system) {
    const own = text(data[field.name]);
    if (own) return nameFrom(own) || own;
  }
  const title = nameFrom(titleOf(data, [collection.titleField, "title", "name", "label"]));
  const base = title || `${nameFrom(collection.name)}-${Date.now().toString(36)}`;
  // a programme is known by its level as well: two levels can teach the same subject
  return collection.name === "programmes" && text(data.lvl) ? `${text(data.lvl)}.${base}` : base;
}

/** The record with its system names filled in where they are empty, lists inside it included. */
export function named(collection: CollectionDef, data: Row, key: string): Row {
  const own = key.slice(key.indexOf(".") + 1);
  return fill(collection.fields, data, collection.name === "programmes" ? own : key);
}

function fill(fields: FieldDef[], data: Row, name: string | null): Row {
  const out: Row = { ...data };
  for (const field of fields) {
    const value = out[field.name];
    if (field.system && isSystemName(field.name)) {
      if (name && (value === undefined || value === null || value === "")) out[field.name] = name;
      continue;
    }
    if (field.kind === "array" && field.fields && Array.isArray(value)) {
      const taken = new Set(value.map((x) => (x as Row | null)?.id).filter(Boolean));
      out[field.name] = value.map((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) return item;
        const row = item as Row;
        const needs = field.fields!.some((f) => f.system && isSystemName(f.name) && !row[f.name]);
        if (!needs) return fill(field.fields!, row, null);
        const base = nameFrom(titleOf(row, ["nav", "title", "label", "name", "heading"])) || "part";
        let free = base;
        for (let n = 2; taken.has(free); n++) free = `${base}-${n}`;
        taken.add(free);
        return fill(field.fields!, row, free);
      });
    } else if (field.kind === "object" && field.fields && value && typeof value === "object" && !Array.isArray(value)) {
      out[field.name] = fill(field.fields, value as Row, null);
    }
  }
  return out;
}
