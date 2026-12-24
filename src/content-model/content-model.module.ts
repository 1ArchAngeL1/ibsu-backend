import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ContentRecord, ContentRecordSchema } from "../schemas/content-record.schema";
import { ContentModelController } from "./content-model.controller";

@Module({
  imports: [MongooseModule.forFeature([{ name: ContentRecord.name, schema: ContentRecordSchema }])],
  controllers: [ContentModelController],
})
export class ContentModelModule {}
