import type { FormStyle } from "./style";
import type { FieldDef, L } from "./definitions";
import { FORMS } from "./definitions";
import { SITE_FORMS } from "./siteForms";

/**
 * Every form the website itself draws: the clubs office's and the
 * conferences' (definitions.ts) and the ones the pages drew by hand
 * (siteForms.ts). Each is written to the `forms` collection once, the first
 * time the API starts without it, and edited in the admin from then on.
 *
 * These are "system" forms: a page of the site is built around each, so
 * they can be changed and switched off but not deleted, and their keys
 * ("join", "contact") are fixed.
 */
export interface SeedForm {
  id: string;
  title: L;
  intro?: L;
  fields: FieldDef[];
  submit: L;
  thanks: L;
  /** the pages that draw it */
  pages: string[];
  confirmation?: { type: "message" | "page" | "url"; url: string; after: "hide" | "reset" };
  footnote?: L;
  style?: Partial<FormStyle>;
}

/**
 * The code forms drew two inputs to a row and a passage or an upload across
 * it; written down as widths, so they look the same as admin forms.
 */
const twoToARow = (fields: FieldDef[]): FieldDef[] =>
  fields.map((f) =>
    f.kind === "group" || f.kind === "rows" || f.kind === "section" || f.kind === "html" || f.kind === "textarea" || f.kind === "file" || f.width
      ? f
      : { ...f, width: "half" },
  );

const CODE: SeedForm[] = FORMS.map((f) => ({
  id: f.id,
  title: f.title,
  intro: f.intro,
  fields: twoToARow(f.fields),
  submit: f.submit,
  thanks: f.thanks,
  pages: ["join", "start", "activity", "goods"].includes(f.id)
    ? [`/student/clubs/${f.id}`]
    : f.id.startsWith("conf-")
      ? [`/research/conferences/${f.id.slice(5)}`]
      : [],
  // the clubs' and conferences' forms: thanks in place of the form, as they were
  style: {},
}));

export const SEED_FORMS: SeedForm[] = [...CODE, ...SITE_FORMS];

/** The site pages a system form lives on, by key. */
export const SYSTEM_PAGES = new Map(SEED_FORMS.map((f) => [f.id, f.pages]));
