/**
 * Query words, and the forms of a word that should find it.
 *
 * Georgian is agglutinative: ბიბლიოთეკა, ბიბლიოთეკის, ბიბლიოთეკაში,
 * ბიბლიოთეკებს are one word to a reader and four strings to a computer, and
 * a search that matched only the form typed would miss most of the site.
 * So a long enough Georgian word is cut back to its stem — the case and
 * plural endings and the noun's final vowel off — and the stem is looked
 * for inside the text, which every inflected form contains. Latin-script
 * words lose a plural "s" the same way. Short words are left whole: cut
 * back, they would match everything.
 */
const KA_ENDINGS = [
  "ებისთვის", "ისთვის", "ებიდან", "ებში", "ებით", "ებად", "ების", "ებმა", "ებს", "ები",
  "იდან", "ამდე", "ისა", "ში", "ით", "ად", "ის", "მა", "ზე", "თან", "ს",
];
const GEORGIAN = /[Ⴀ-ჿ]/;

export function stem(word: string): string {
  const w = word.toLocaleLowerCase();
  if (GEORGIAN.test(w)) {
    if (w.length < 5) return w;
    let s = w;
    for (const e of KA_ENDINGS) {
      if (s.endsWith(e) && s.length - e.length >= 4) {
        s = s.slice(0, -e.length);
        break;
      }
    }
    // the noun's own final vowel (ბიბლიოთეკა → ბიბლიოთეკ), which a case ending replaces
    if (/[აეიოუ]$/.test(s) && s.length > 4) s = s.slice(0, -1);
    return s;
  }
  if (w.length > 4 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

/** the query as stems, longest first, at most six */
export function queryStems(q: string): string[] {
  const words = q
    .toLocaleLowerCase()
    .split(/[\s,.;:!?«»"“”„()[\]{}]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);
  return [...new Set(words.map(stem))].slice(0, 6);
}

/** how many times `needle` occurs in `hay` (both lower-case) */
export function count(hay: string, needle: string): number {
  if (!needle) return 0;
  let n = 0;
  let i = hay.indexOf(needle);
  while (i !== -1) {
    n++;
    i = hay.indexOf(needle, i + needle.length);
  }
  return n;
}
