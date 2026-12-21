/**
 * How a form looks — the old site's Fluent Forms "Appearance" (its Form
 * Styler), held to the site's own palette and shapes: an editor chooses
 * among the looks the site's forms already have, and a few colours from the
 * brand, rather than any colour at all. Custom CSS is there for the rest,
 * scoped to the one form.
 */
export const PALETTE = ["yellow", "navy", "blue", "green", "red", "white"] as const;
export type Swatch = (typeof PALETTE)[number];

export interface FormStyle {
  /** small capitals over the field, plain words, or bold navy */
  labels: "caps" | "plain" | "bold";
  /** above each field, or hidden (the placeholder carries the words) */
  labelPlacement: "top" | "hidden";
  /** a white box with a border, a pale filled box, or a line underneath */
  fields: "outline" | "filled" | "underline";
  shape: "rounded" | "square" | "pill";
  size: "compact" | "normal" | "large";
  /** the colour of a focused field, a ticked box, the required star */
  accent: Exclude<Swatch, "white" | "yellow"> | "amber";
  button: {
    color: Swatch;
    width: "auto" | "full";
    align: "left" | "center" | "right";
    shape: "pill" | "rounded" | "square";
    arrow: boolean;
  };
  /** how wide the form may grow inside where it is placed */
  width: "full" | "wide" | "narrow";
  /** the "* required fields" line beside the button */
  requiredNote: boolean;
  /** CSS for this form only; `&` or `:scope` is the form */
  css: string;
}

export const DEFAULT_STYLE: FormStyle = {
  labels: "caps",
  labelPlacement: "top",
  fields: "outline",
  shape: "rounded",
  size: "normal",
  accent: "amber",
  button: { color: "yellow", width: "auto", align: "left", shape: "pill", arrow: true },
  width: "full",
  requiredNote: true,
  css: "",
};

const one = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

export function cleanStyle(value: unknown): FormStyle {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const b = (v.button && typeof v.button === "object" ? v.button : {}) as Record<string, unknown>;
  const d = DEFAULT_STYLE;
  return {
    labels: one(v.labels, ["caps", "plain", "bold"] as const, d.labels),
    labelPlacement: one(v.labelPlacement, ["top", "hidden"] as const, d.labelPlacement),
    fields: one(v.fields, ["outline", "filled", "underline"] as const, d.fields),
    shape: one(v.shape, ["rounded", "square", "pill"] as const, d.shape),
    size: one(v.size, ["compact", "normal", "large"] as const, d.size),
    accent: one(v.accent, ["amber", "navy", "blue", "green", "red"] as const, d.accent),
    button: {
      color: one(b.color, PALETTE, d.button.color),
      width: one(b.width, ["auto", "full"] as const, d.button.width),
      align: one(b.align, ["left", "center", "right"] as const, d.button.align),
      shape: one(b.shape, ["pill", "rounded", "square"] as const, d.button.shape),
      arrow: typeof b.arrow === "boolean" ? b.arrow : d.button.arrow,
    },
    width: one(v.width, ["full", "wide", "narrow"] as const, d.width),
    requiredNote: typeof v.requiredNote === "boolean" ? v.requiredNote : d.requiredNote,
    // no way out of the <style> it is written into
    css: typeof v.css === "string" ? v.css.slice(0, 20_000).replace(/<\/?\s*style/gi, "").replace(/</g, "") : "",
  };
}

/** A partial style (a seed's) over the defaults. */
export function withDefaults(partial: Partial<FormStyle> | undefined): FormStyle {
  return cleanStyle({ ...DEFAULT_STYLE, ...(partial ?? {}), button: { ...DEFAULT_STYLE.button, ...(partial?.button ?? {}) } });
}
