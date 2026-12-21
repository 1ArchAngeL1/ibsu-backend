import type { FormNotification } from "../schemas/form.schema";
import type { FormSubmission } from "../schemas/form-submission.schema";
import { addresses, isEmail, type OutgoingMail } from "../mail/mail.service";
import { isDisplay, type FieldDef, type FormDef, type InputDef, type L } from "./definitions";

/**
 * A form's email notification, written out for one answer.
 *
 * The subject and body take the old site's smart codes — what editors
 * typed into Fluent Forms for years:
 *
 *   {inputs.email}        one field's answer, by the field's name
 *   {all_data}            every answer, as a table
 *   {form_title}          the form's title
 *   {submission.id}       the answer's number (#5806)
 *   {submission.date}     when it arrived
 *   {submission.source_url}  the page it was sent from
 *   {submission.admin_url}   the answer in the admin
 *   {site.title}          the university's name
 *
 * Values are escaped in the body (it is HTML) and left as typed in the
 * subject (it is not).
 */
export const SMART_CODES: { code: string; label: string }[] = [
  { code: "{all_data}", label: "All answers" },
  { code: "{form_title}", label: "Form title" },
  { code: "{submission.id}", label: "Entry number" },
  { code: "{submission.date}", label: "Submitted on" },
  { code: "{submission.source_url}", label: "Page it was sent from" },
  { code: "{submission.admin_url}", label: "Link to the entry in the admin" },
  { code: "{site.title}", label: "Site title" },
];

const SITE_TITLE = "International Black Sea University";

type Row = FormSubmission & { _id: unknown };

export function renderNotification(
  note: FormNotification,
  form: FormDef,
  row: Row,
): Omit<OutgoingMail, "source"> | null {
  const locale = row.locale === "en" ? "en" : "ka";
  const inputs = flatInputs(form.fields);

  const to =
    note.to?.type === "field"
      ? [String((row.data ?? {})[note.to.field] ?? "")].filter(isEmail)
      : addresses(note.to?.email ?? "");
  if (to.length === 0) return null;

  const origin = originOf(row.meta?.url ?? "");
  const date = (row.createdAt ? new Date(row.createdAt) : new Date())
    .toISOString()
    .replace("T", " ")
    .slice(0, 16);
  const codes = (html: boolean): Record<string, string> => {
    const esc = html ? escapeHtml : (s: string) => s;
    const out: Record<string, string> = {
      "{form_title}": esc(pick(form.title, locale)),
      "{submission.id}": String(row.serial ?? ""),
      "{submission.date}": `${date} UTC`,
      "{submission.source_url}": esc(row.meta?.url ?? ""),
      "{submission.admin_url}": origin ? `${origin}/admin/forms/entries/${String(row._id)}` : "",
      "{site.title}": SITE_TITLE,
      "{all_data}": html ? allDataHtml(form.fields, row.data ?? {}, locale) : allDataText(form.fields, row.data ?? {}, locale),
    };
    for (const field of inputs) {
      out[`{inputs.${field.name}}`] = esc(valueText(field, (row.data ?? {})[field.name], locale));
    }
    return out;
  };
  const fill = (template: string, html: boolean) => {
    const map = codes(html);
    return template.replace(/\{[a-z_]+(?:\.[\w-]+)?\}/gi, (code) => map[code] ?? (code.startsWith("{inputs.") ? "" : code));
  };

  const subject = fill(note.subject || "{form_title}", false).replace(/\s+/g, " ").trim().slice(0, 250);
  const body = fill(note.body?.trim() ? note.body : "{all_data}", true);
  const replyTo = fill(note.replyTo ?? "", false).trim();
  return {
    to,
    subject,
    html: wrap(body),
    replyTo: isEmail(replyTo) ? replyTo : undefined,
    bcc: addresses(note.bcc ?? ""),
    fromName: note.fromName?.trim() || undefined,
    fromEmail: note.fromEmail?.trim() || undefined,
  };
}

/** The inputs answered at the top level of an answer, by name. */
function flatInputs(fields: FieldDef[]): InputDef[] {
  return fields.filter((f): f is InputDef => !isDisplay(f) && f.kind !== "group" && f.kind !== "rows");
}

const pick = (value: L | undefined, locale: "ka" | "en") => (value ? value[locale] || value.ka || value.en || "" : "");

/** One answer as words: an option's label rather than its value. */
export function valueText(field: InputDef, value: unknown, locale: "ka" | "en"): string {
  const label = (v: string) => {
    const option = field.options?.find((o) => o.value === v);
    return option ? pick(option.label, locale) || v : v;
  };
  if (Array.isArray(value)) return value.map((v) => label(String(v))).join(", ");
  if (typeof value !== "string") return "";
  if (field.kind === "consent") return value === "yes" ? (locale === "ka" ? "დიახ" : "Yes") : "";
  if (field.kind === "select" || field.kind === "radio") return label(value);
  return value;
}

function allDataHtml(fields: FieldDef[], data: Record<string, unknown>, locale: "ka" | "en"): string {
  const rows: string[] = [];
  const line = (label: string, value: string) =>
    rows.push(
      `<tr><td style="padding:8px 12px;border-bottom:1px solid #e6e9ef;color:#5b6575;vertical-align:top;width:38%">${escapeHtml(label)}</td><td style="padding:8px 12px;border-bottom:1px solid #e6e9ef;color:#1b2533;white-space:pre-wrap">${value}</td></tr>`,
    );
  const cell = (field: InputDef, value: unknown) => {
    const text = valueText(field, value, locale);
    if (field.kind === "file" && text) return `<a href="${escapeHtml(text)}">${escapeHtml(decodeURIComponent(text.split("/").pop() ?? text))}</a>`;
    return escapeHtml(text) || "&mdash;";
  };
  for (const field of fields) {
    if (isDisplay(field) || field.kind === "hidden") continue;
    if (field.kind === "group") {
      const group = (data[field.name] ?? {}) as Record<string, unknown>;
      for (const f of field.fields) line(`${pick(field.label, locale)} › ${pick(f.label, locale)}`, cell(f, group[f.name]));
    } else if (field.kind === "rows") {
      const list = Array.isArray(data[field.name]) ? (data[field.name] as Record<string, unknown>[]) : [];
      list.forEach((r, i) =>
        line(
          `${pick(field.label, locale)} ${i + 1}`,
          field.columns.map((c) => `${escapeHtml(pick(c.label, locale))}: ${cell(c, r[c.name])}`).join("<br>"),
        ),
      );
    } else {
      const label = pick(field.label, locale) || (field.kind === "consent" ? (locale === "ka" ? "თანხმობა" : "Consent") : field.name);
      line(label, cell(field, data[field.name]));
    }
  }
  return `<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;max-width:640px;font-size:14px">${rows.join("")}</table>`;
}

function allDataText(fields: FieldDef[], data: Record<string, unknown>, locale: "ka" | "en"): string {
  return flatInputs(fields)
    .filter((f) => f.kind !== "hidden")
    .map((f) => `${pick(f.label, locale) || f.name}: ${valueText(f, data[f.name], locale)}`)
    .join(", ");
}

function wrap(body: string): string {
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1b2533">${body}</div>`;
}

function originOf(url: string): string {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.hostname === "localhost" ? u.origin : "";
  } catch {
    return "";
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
