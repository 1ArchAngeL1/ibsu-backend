import { Controller, Get, NotFoundException, Param } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { ContentRecord, type ContentRecordDocument } from "../schemas/content-record.schema";
import { CONTENT_MODEL, collectionGroups, findCollection } from "./catalogue";
import type { CollectionDef, FieldDef, FieldOption } from "./types";
import { walkFields } from "./types";

/**
 * The admin reads the content model from here rather than importing it.
 *
 * That is what keeps the admin generic: it has no idea what an
 * announcement is, it renders whatever fields this describes. Adding a
 * collection to the model gives the admin a screen for it with no UI work.
 */
@Controller("content-model")
export class ContentModelController {
  constructor(@InjectModel(ContentRecord.name) private readonly records: Model<ContentRecordDocument>) {}

  @Get()
  model() {
    return CONTENT_MODEL;
  }

  @Get("groups")
  groups() {
    return collectionGroups().map((g) => ({
      group: g.group,
      collections: g.collections.map((c) => ({
        name: c.name,
        label: c.label,
        kind: c.kind,
        description: c.description ?? null,
      })),
    }));
  }

  @Get(":name")
  async one(@Param("name") name: string) {
    const collection = findCollection(name);
    if (!collection) throw new NotFoundException(`No collection called ${name}.`);
    return this.withChoices(collection);
  }

  /** The collection with the choices that are records read in: a vacancy's categories. */
  private async withChoices(collection: CollectionDef): Promise<CollectionDef> {
    const wanted = new Set<string>();
    walkFields(collection.fields, (field) => void (field.optionsFrom && wanted.add(field.optionsFrom)));
    if (wanted.size === 0) return collection;
    const choices = new Map<string, FieldOption[]>();
    for (const from of wanted) {
      const source = findCollection(from);
      const rows = await this.records
        .find({ collectionName: from, status: { $ne: "archived" } })
        .sort({ order: 1 })
        .select("key data draft")
        .lean<{ key: string; data: Record<string, unknown> | null; draft: Record<string, unknown> | null }[]>()
        .exec();
      choices.set(
        from,
        rows.map(({ key, data, draft }) => {
          const row = draft ?? data ?? {};
          const name = row[source?.titleField ?? "name"] as { ka?: string; en?: string } | string | undefined;
          const label = typeof name === "string" ? name : [name?.ka, name?.en].filter(Boolean).join(" · ");
          return { value: typeof row.id === "string" && row.id ? row.id : key, label: label || key };
        }),
      );
    }
    const fill = (fields: FieldDef[]): FieldDef[] =>
      fields.map((field) => ({
        ...field,
        ...(field.optionsFrom ? { options: choices.get(field.optionsFrom) ?? [] } : {}),
        ...(field.fields ? { fields: fill(field.fields) } : {}),
      }));
    return { ...collection, fields: fill(collection.fields) };
  }
}
