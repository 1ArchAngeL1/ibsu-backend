import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, SchemaTypes } from "mongoose";

export const SUBMISSION_STATUSES = ["new", "read", "archived"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

/**
 * One answer to one of the site's forms (src/forms/definitions.ts).
 *
 * `data` is the answer as validated against the form's fields: their names
 * as keys, a group as an object, a table as a list of objects. The labels
 * are not copied in — the admin reads them from the definition — so a
 * form's wording can be improved without touching what was already sent.
 */
@Schema({ timestamps: true, collection: "formSubmissions", minimize: false })
export class FormSubmission {
  @Prop({ type: String, required: true, index: true })
  form!: string;

  @Prop({ type: SchemaTypes.Mixed, required: true })
  data!: Record<string, unknown>;

  /** the language the applicant filled it in */
  @Prop({ type: String, default: "ka" })
  locale!: string;

  @Prop({ type: String, enum: SUBMISSION_STATUSES, default: "new", index: true })
  status!: SubmissionStatus;

  createdAt?: Date;
}

export type FormSubmissionDocument = HydratedDocument<FormSubmission>;
export const FormSubmissionSchema = SchemaFactory.createForClass(FormSubmission);
FormSubmissionSchema.index({ form: 1, createdAt: -1 });
