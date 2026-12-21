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
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ConfigService } from "@nestjs/config";
import { timingSafeEqual } from "node:crypto";
import { Public } from "../common/decorators/public.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser, type AuthUser } from "../common/decorators/current-user.decorator";
import type { AppConfig } from "../config/configuration";
import { FormsService, MAX_FILE_BYTES, type UploadedForm } from "./forms.service";
import { FormsAdminService, isEntryAction, type EntryQuery, type EntryTab } from "./forms-admin.service";

/**
 * The site's forms.
 *
 * Reading a form is public — the website renders it from this. Answering
 * one is public too, but only through the website's server: the request
 * has to carry the secret the site already shares with this API for
 * previews (never sent to a browser), and the site names the address it is
 * answering for in `x-client-ip`, which the limit is kept against. The
 * body is a plain object, validated against the form's own fields in the
 * service, so it is not described by a DTO.
 *
 * Everything under `forms/` is the admin's (the old site's Fluent Forms):
 * making and changing forms and reading the answers needs the editor role,
 * because the answers hold people's names, numbers and phone numbers.
 * Deleting a form or an answer for good needs an admin.
 */
@Controller()
export class FormsController {
  constructor(
    private readonly forms: FormsService,
    private readonly admin: FormsAdminService,
    private readonly config: ConfigService<{ app: AppConfig }, true>,
  ) {}

  private gate(secret: string | undefined) {
    const expected = this.config.get("app", { infer: true }).previewSecret;
    if (!secret || !same(secret, expected)) {
      throw new ForbiddenException("Forms are answered through the website.");
    }
  }

  /* ------------------------------------------------------------ public */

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
    @Headers("x-client-agent") agent: string | undefined,
    @Headers("x-source-url") source: string | undefined,
  ) {
    this.gate(secret);
    await this.forms.assertExists(id); // 404 before anything is counted
    const ip = (client ?? "").slice(0, 64) || "unknown";
    this.forms.limit(id, ip);
    return this.forms.submit(id, body?.data, body?.locale ?? "ka", {
      ip: ip === "unknown" ? "" : ip,
      agent: (agent ?? "").slice(0, 400),
      url: /^https?:\/\//.test(source ?? "") ? (source ?? "").slice(0, 500) : "",
    });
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
    this.gate(secret);
    await this.forms.assertExists(id);
    this.forms.limit(`${id}#files`, (client ?? "").slice(0, 64) || "unknown");
    return this.forms.upload(id, file);
  }

  /* ------------------------------------------------------- admin: forms */

  @Get("forms")
  @Roles("editor")
  overview() {
    return this.admin.overview();
  }

  /** For the menu's badge: answers nobody has opened yet. */
  @Get("forms/unread")
  @Roles("editor")
  unread() {
    return this.admin.unread();
  }

  @Get("forms/templates")
  @Roles("editor")
  templates() {
    return this.admin.templates();
  }

  @Post("forms")
  @Roles("editor")
  create(@Body() body: { template?: string; title?: string }, @CurrentUser() user: AuthUser | undefined) {
    return this.admin.create(body ?? {}, user?.name ?? "");
  }

  /* ----------------------------------------------------- admin: entries */

  @Get("forms/entries")
  @Roles("editor")
  entries(
    @Query("form") form?: string,
    @Query("tab") tab?: string,
    @Query("search") search?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("skip") skip?: string,
    @Query("limit") limit?: string,
  ) {
    return this.admin.entries(query({ form, tab, search, from, to, skip, limit }));
  }

  @Get("forms/entries/stats")
  @Roles("editor")
  stats(@Query("form") form?: string, @Query("from") from?: string, @Query("to") to?: string) {
    return this.admin.stats(query({ form, from, to }));
  }

  @Post("forms/entries/bulk")
  @Roles("editor")
  bulk(@Body() body: { ids?: unknown; action?: unknown }) {
    if (!isEntryAction(body?.action)) throw new BadRequestException("Unknown action.");
    return this.admin.bulk(ids(body?.ids), body.action);
  }

  /** Deleting answers for good — from the trash — is an admin's to do. */
  @Post("forms/entries/delete")
  @Roles("admin")
  destroy(@Body() body: { ids?: unknown }) {
    return this.admin.destroy(ids(body?.ids));
  }

  @Get("forms/entries/:sid")
  @Roles("editor")
  entry(@Param("sid") sid: string, @Query("read") read?: string) {
    return this.admin.entry(sid, read === "1");
  }

  @Post("forms/entries/:sid/notes")
  @Roles("editor")
  note(@Param("sid") sid: string, @Body() body: { text?: string }, @CurrentUser() user: AuthUser | undefined) {
    return this.admin.addNote(sid, String(body?.text ?? ""), user?.name ?? "");
  }

  @Post("forms/entries/:sid/resend")
  @Roles("editor")
  resend(@Param("sid") sid: string, @Body() body: { only?: unknown }) {
    return this.admin.resend(sid, Array.isArray(body?.only) ? body.only.map(String) : undefined);
  }

  /* ---------------------------------------------------- admin: one form */

  @Get("forms/:key")
  @Roles("editor")
  one(@Param("key") key: string) {
    return this.admin.forEdit(key);
  }

  @Put("forms/:key")
  @Roles("editor")
  update(@Param("key") key: string, @Body() body: Record<string, unknown>, @CurrentUser() user: AuthUser | undefined) {
    return this.admin.update(key, body ?? {}, user?.name ?? "");
  }

  @Patch("forms/:key/status")
  @Roles("editor")
  status(@Param("key") key: string, @Body() body: { status?: string }) {
    if (body?.status !== "active" && body?.status !== "inactive") throw new BadRequestException("status is active or inactive.");
    return this.admin.setStatus(key, body.status);
  }

  @Post("forms/:key/duplicate")
  @Roles("editor")
  duplicate(@Param("key") key: string, @CurrentUser() user: AuthUser | undefined) {
    return this.admin.duplicate(key, user?.name ?? "");
  }

  @Delete("forms/:key")
  @Roles("admin")
  remove(@Param("key") key: string) {
    return this.admin.remove(key);
  }
}

const TABS: EntryTab[] = ["all", "new", "read", "favorites", "spam", "trash"];

function query(q: Record<string, string | undefined>): EntryQuery {
  return {
    form: q.form || undefined,
    tab: TABS.includes(q.tab as EntryTab) ? (q.tab as EntryTab) : "all",
    search: (q.search ?? "").slice(0, 200),
    from: q.from,
    to: q.to,
    skip: Number(q.skip) || 0,
    limit: Number(q.limit) || 50,
  };
}

function ids(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
