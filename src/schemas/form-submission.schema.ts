import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, SchemaTypes } from "mongoose";

/**
 * Where an answer is: unread, read, or set aside as spam or into the trash
 * (Fluent Forms' Entries tabs). Favourites are a flag beside the status, as
 * they were there, so a starred answer can still be read or unread.
 */
export const SUBMISSION_STATUSES = ["new", "read", "spam", "trash"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export interface SubmissionMeta {
  ip: string;
  browser: string;
  os: string;
  device: string;
  /** the page it was sent from */
  url: string;
}

export interface SubmissionNote {
  text: string;
  by: string;
  at: Date;
}

/**
 * One answer to one of the site's forms (src/forms/definitions.ts, or one
 * made in the admin).
 *
 * `data` is the answer as validated against the form's fields: their names
 * as keys, a group as an object, a table as a list of objects, ticked boxes
 * as a list. The labels are not copied in — the admin reads them from the
 * form — so a form's wording can be improved without touching what was
 * already sent.
 */
@Schema({ timestamps: true, collection: "formSubmissions", minimize: false })
export class FormSubmission {
  @Prop({ type: String, required: true, index: true })
  form!: string;

  /** #n across every form, in the order they arrived */
  @Prop({ type: Number, index: true })
  serial?: number;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  data!: Record<string, unknown>;

  /** the language the applicant filled it in */
  @Prop({ type: String, default: "ka" })
  locale!: string;

  @Prop({ type: String, default: "new", index: true })
  status!: SubmissionStatus;

  @Prop({ type: Boolean, default: false })
  favorite!: boolean;

  @Prop({ type: SchemaTypes.Mixed, default: null })
  meta!: SubmissionMeta | null;

  @Prop({ type: SchemaTypes.Mixed, default: () => [] })
  notes!: SubmissionNote[];

  /** every answer's values in one lower-case line, for the search box */
  @Prop({ type: String, default: "", select: false })
  text!: string;

  createdAt?: Date;
}

export type FormSubmissionDocument = HydratedDocument<FormSubmission>;
export const FormSubmissionSchema = SchemaFactory.createForClass(FormSubmission);
FormSubmissionSchema.index({ form: 1, createdAt: -1 });
FormSubmissionSchema.index({ createdAt: -1 });
