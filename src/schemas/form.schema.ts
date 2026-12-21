import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, SchemaTypes } from "mongoose";
import type { FieldDef, L } from "../forms/definitions";
import type { FormStyle } from "../forms/style";

export const FORM_STATUSES = ["active", "inactive"] as const;
export type FormStatus = (typeof FORM_STATUSES)[number];

/** What happens once a form is sent (Fluent Forms: Confirmation Settings). */
export interface FormConfirmation {
  /** a message in place of the form, a page of this site, or any address */
  type: "message" | "page" | "url";
  message: L;
  /** `page`: a path on this site (/about); `url`: an https:// address */
  url: string;
  /** `message`: hide the form under the message, or empty it for another answer */
  after: "hide" | "reset";
}

export interface FormSettings {
  confirmation: FormConfirmation;
  /** Scheduling & Restrictions: take at most this many answers */
  limit: { enabled: boolean; max: number; message: L };
  /** Scheduling & Restrictions: take answers only between these moments (ISO) */
  schedule: { enabled: boolean; start: string; end: string; pending: L; expired: L };
}

/** One email sent when an answer arrives (Fluent Forms: Email Notifications). */
export interface FormNotification {
  id: string;
  name: string;
  enabled: boolean;
  /** to fixed addresses, or to the address given in one of the form's fields */
  to: { type: "email" | "field"; email: string; field: string };
  subject: string;
  /** HTML, with {inputs.name}, {all_data} and the other smart codes */
  body: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  bcc: string;
}

/**
 * A form: one made in the admin (Forms → New form), or the settings of one
 * of the forms defined in code (src/forms/definitions.ts), which are
 * `builtin` — their fields are the code's, and only their notifications,
 * confirmation and status are kept here.
 *
 * `key` is what everything else names the form by: the submissions, the
 * page builder's form block, the site's /api/forms route. A form made here
 * is keyed by its number ("28"), the number the list shows as #28, as
 * Fluent Forms did on the old site.
 */
@Schema({ timestamps: true, collection: "forms", minimize: false })
export class Form {
  @Prop({ type: String, required: true, unique: true })
  key!: string;

  /** #n in the list; none for a built-in form */
  @Prop({ type: Number, default: null })
  number!: number | null;

  /**
   * Retired 21.12: a form whose fields were in code. Every such form is now
   * a `system` form with its fields here; the flag stays false.
   */
  @Prop({ type: Boolean, default: false })
  builtin!: boolean;

  /** one a page of the site is built around: editable, not deletable */
  @Prop({ type: Boolean, default: false })
  system!: boolean;

  @Prop({ type: SchemaTypes.Mixed, default: () => ({ ka: "", en: "" }) })
  title!: L;

  @Prop({ type: SchemaTypes.Mixed, default: () => ({ ka: "", en: "" }) })
  intro!: L;

  @Prop({ type: String, enum: FORM_STATUSES, default: "active" })
  status!: FormStatus;

  @Prop({ type: SchemaTypes.Mixed, default: () => [] })
  fields!: FieldDef[];

  @Prop({ type: SchemaTypes.Mixed, default: () => ({ ka: "გაგზავნა", en: "Submit" }) })
  submit!: L;

  @Prop({ type: SchemaTypes.Mixed, default: () => ({}) })
  settings!: FormSettings;

  @Prop({ type: SchemaTypes.Mixed, default: () => [] })
  notifications!: FormNotification[];

  /** Appearance (style.ts) */
  @Prop({ type: SchemaTypes.Mixed, default: () => ({}) })
  style!: Partial<FormStyle>;

  /** small print under the button */
  @Prop({ type: SchemaTypes.Mixed, default: () => ({ ka: "", en: "" }) })
  footnote!: L;

  /** the old site's Fluent Forms id, for a form brought over from it */
  @Prop({ type: Number, default: null })
  wpId!: number | null;

  @Prop({ type: String, default: "" })
  updatedBy!: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export type FormDocument = HydratedDocument<Form>;
export const FormSchema = SchemaFactory.createForClass(Form);
