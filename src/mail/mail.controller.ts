import { Body, Controller, Delete, Get, Post, Put, Query } from "@nestjs/common";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser, type AuthUser } from "../common/decorators/current-user.decorator";
import { MailService, type SmtpSettings } from "./mail.service";

/**
 * Email → Settings, Send a Test, Email Log: the old site's Easy WP SMTP.
 * Admins only — it holds the mail server's password, and a test email is
 * a message sent in the university's name.
 */
@Controller("mail")
@Roles("admin")
export class MailController {
  constructor(private readonly mail: MailService) {}

  @Get("settings")
  settings() {
    return this.mail.view();
  }

  @Put("settings")
  save(
    @Body() body: Partial<SmtpSettings> & { password?: string; clearPassword?: boolean },
    @CurrentUser() user: AuthUser | undefined,
  ) {
    return this.mail.save(body ?? {}, user?.name ?? "");
  }

  @Post("test")
  test(@Body() body: { to?: string; html?: boolean }) {
    return this.mail.test(String(body?.to ?? ""), body?.html !== false);
  }

  @Get("log")
  log(@Query("skip") skip?: string, @Query("limit") limit?: string, @Query("status") status?: string) {
    return this.mail.logPage(Number(skip) || 0, Number(limit) || 50, status);
  }

  @Delete("log")
  clear() {
    return this.mail.clearLog();
  }
}
