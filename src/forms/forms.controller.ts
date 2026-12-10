import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ConfigService } from "@nestjs/config";
import { timingSafeEqual } from "node:crypto";
import { Public } from "../common/decorators/public.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import type { AppConfig } from "../config/configuration";
import { SUBMISSION_STATUSES, type SubmissionStatus } from "../schemas/form-submission.schema";
import { FormsService, MAX_FILE_BYTES, type UploadedForm } from "./forms.service";

/**
 * The application forms (src/forms/definitions.ts).
 *
 * Reading a form is public — the website renders it from this. Answering
 * one is public too, but only through the website's server: the request
 * has to carry the secret the site already shares with this API for
 * previews (never sent to a browser), and the site names the address it is
 * answering for in `x-client-ip`, which the limit is kept against. The
 * body is a plain object, validated against the form's own fields in the
 * service, so it is not described by a DTO.
 *
 * Reading the answers needs the editor role: they hold students' names,
 * numbers and phone numbers. Deleting one needs an admin.
 */
@Controller()
export class FormsController {
  constructor(
    private readonly forms: FormsService,
    private readonly config: ConfigService<{ app: AppConfig }, true>,
  ) {}

  @Get("site/forms/:id")
  @Public()
  read(@Param("id") id: string) {
    return this.forms.resolved(id);
  }

  @Post("site/forms/:id")
  @Public()
  async submit(
    @Param("id") id: string,
    @Body() body: { data?: unknown; locale?: string },
    @Headers("x-site-secret") secret: string | undefined,
    @Headers("x-client-ip") client: string | undefined,
  ) {
    const expected = this.config.get("app", { infer: true }).previewSecret;
    if (!secret || !same(secret, expected)) {
      throw new ForbiddenException("Forms are answered through the website.");
    }
    this.forms.definition(id); // 404 before anything is counted
    this.forms.limit(id, (client ?? "").slice(0, 64) || "unknown");
    return this.forms.submit(id, body?.data, body?.locale ?? "ka");
  }

  /**
   * A file for a form's upload field, sent before the answer that names it.
   * The same gate as an answer: only through the website, and counted
   * against the same address (under its own key, so a few uploads do not
   * use up the answer itself).
   */
  @Post("site/forms/:id/files")
  @Public()
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  async upload(
    @Param("id") id: string,
    @UploadedFile() file: UploadedForm | undefined,
    @Headers("x-site-secret") secret: string | undefined,
    @Headers("x-client-ip") client: string | undefined,
  ) {
    const expected = this.config.get("app", { infer: true }).previewSecret;
    if (!secret || !same(secret, expected)) {
      throw new ForbiddenException("Forms are answered through the website.");
    }
    this.forms.definition(id);
    this.forms.limit(`${id}#files`, (client ?? "").slice(0, 64) || "unknown");
    return this.forms.upload(id, file);
  }

  @Get("forms")
  @Roles("editor")
  overview() {
    return this.forms.overview();
  }

  @Get("forms/:id/submissions")
  @Roles("editor")
  list(
    @Param("id") id: string,
    @Query("status") status?: string,
    @Query("skip") skip?: string,
    @Query("limit") limit?: string,
  ) {
    return this.forms.list(id, asStatus(status), Number(skip) || 0, Number(limit) || 50);
  }

  @Patch("forms/submissions/:sid")
  @Roles("editor")
  setStatus(@Param("sid") sid: string, @Body() body: { status?: string }) {
    const status = asStatus(body?.status);
    if (!status) throw new BadRequestException(`status is one of ${SUBMISSION_STATUSES.join(", ")}.`);
    return this.forms.setStatus(sid, status);
  }

  @Delete("forms/submissions/:sid")
  @Roles("admin")
  remove(@Param("sid") sid: string) {
    return this.forms.remove(sid);
  }
}

function asStatus(value: string | undefined): SubmissionStatus | undefined {
  return SUBMISSION_STATUSES.includes(value as SubmissionStatus) ? (value as SubmissionStatus) : undefined;
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
