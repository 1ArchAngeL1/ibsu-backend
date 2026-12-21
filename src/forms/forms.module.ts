import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { FormSubmission, FormSubmissionSchema } from "../schemas/form-submission.schema";
import { ContentRecord, ContentRecordSchema } from "../schemas/content-record.schema";
import { Form, FormSchema } from "../schemas/form.schema";
import { Counter, CounterSchema } from "../schemas/setting.schema";
import { MailModule } from "../mail/mail.module";
import { PublishModule } from "../publish/publish.module";
import { FormsService } from "./forms.service";
import { FormsAdminService } from "./forms-admin.service";
import { StorageService } from "../storage/storage.service";
import { FormsController } from "./forms.controller";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: FormSubmission.name, schema: FormSubmissionSchema },
      { name: Form.name, schema: FormSchema },
      { name: Counter.name, schema: CounterSchema },
      // read-only here: the join form's list of clubs is the register's, and
      // the page builder's pages say where each form is placed
      { name: ContentRecord.name, schema: ContentRecordSchema },
    ]),
    MailModule,
    PublishModule,
  ],
  providers: [FormsService, FormsAdminService, StorageService],
  controllers: [FormsController],
})
export class FormsModule {}
