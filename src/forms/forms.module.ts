import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { FormSubmission, FormSubmissionSchema } from "../schemas/form-submission.schema";
import { ContentRecord, ContentRecordSchema } from "../schemas/content-record.schema";
import { FormsService } from "./forms.service";
import { StorageService } from "../storage/storage.service";
import { FormsController } from "./forms.controller";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: FormSubmission.name, schema: FormSubmissionSchema },
      // read-only here: the join form's list of clubs is the register's
      { name: ContentRecord.name, schema: ContentRecordSchema },
    ]),
  ],
  providers: [FormsService, StorageService],
  controllers: [FormsController],
})
export class FormsModule {}
