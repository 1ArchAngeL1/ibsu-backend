import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, SchemaTypes } from "mongoose";

/**
 * One of the API's own settings, by name — the SMTP connection ("smtp").
 * Kept out of the content records on purpose: nothing here is published,
 * revised or shown on the site, and part of it is a password.
 */
@Schema({ timestamps: true, collection: "settings", minimize: false })
export class Setting {
  @Prop({ type: String, required: true, unique: true })
  key!: string;

  @Prop({ type: SchemaTypes.Mixed, default: () => ({}) })
  value!: Record<string, unknown>;

  @Prop({ type: String, default: "" })
  updatedBy!: string;
}

export type SettingDocument = HydratedDocument<Setting>;
export const SettingSchema = SchemaFactory.createForClass(Setting);

/** A running number, by name: the forms' #n, the answers' #n. */
@Schema({ collection: "counters" })
export class Counter {
  @Prop({ type: String, required: true })
  _id!: string;

  @Prop({ type: Number, default: 0 })
  seq!: number;
}

export type CounterDocument = HydratedDocument<Counter>;
export const CounterSchema = SchemaFactory.createForClass(Counter);

/** One email the API tried to send (Easy WP SMTP: Email Log). */
@Schema({ timestamps: true, collection: "emailLog" })
export class EmailLog {
  @Prop({ type: [String], default: [] })
  to!: string[];

  @Prop({ type: String, default: "" })
  subject!: string;

  @Prop({ type: String, enum: ["sent", "failed", "skipped"], required: true })
  status!: "sent" | "failed" | "skipped";

  @Prop({ type: String, default: "" })
  error!: string;

  /** what sent it: "test", or "form:<key>" */
  @Prop({ type: String, default: "" })
  source!: string;

  createdAt?: Date;
}

export type EmailLogDocument = HydratedDocument<EmailLog>;
export const EmailLogSchema = SchemaFactory.createForClass(EmailLog);
// three months of history, then Mongo drops it
EmailLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });
