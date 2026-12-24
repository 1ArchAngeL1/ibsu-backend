import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { CopyEntry, CopyEntrySchema } from "../schemas/copy-entry.schema";
import { ContentRecord, ContentRecordSchema } from "../schemas/content-record.schema";
import { Form, FormSchema } from "../schemas/form.schema";
import { Post, PostSchema } from "../schemas/post.schema";
import { LocateController } from "./locate.controller";
import { LocateService } from "./locate.service";

@Module({
  imports: [
    // read-only here, all four
    MongooseModule.forFeature([
      { name: CopyEntry.name, schema: CopyEntrySchema },
      { name: ContentRecord.name, schema: ContentRecordSchema },
      { name: Form.name, schema: FormSchema },
      { name: Post.name, schema: PostSchema },
    ]),
  ],
  providers: [LocateService],
  controllers: [LocateController],
})
export class LocateModule {}
