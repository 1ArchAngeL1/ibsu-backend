/**
 * An uploaded file's name as it was written.
 *
 * A form sends the name in UTF-8 and the parser reads it as Latin-1, so
 * `განაცხადი.pdf` arrives as `áƒ’áƒ…`. Put back where that is what happened:
 * every letter fits in a byte, and the bytes are good UTF-8. Anything else
 * is left alone.
 */
export function fileName(raw: string): string {
  if (!/[\u0080-ÿ]/.test(raw) || /[^\u0000-ÿ]/.test(raw)) return raw;
  const read = Buffer.from(raw, "latin1").toString("utf8");
  return read.includes("�") ? raw : read;
}
