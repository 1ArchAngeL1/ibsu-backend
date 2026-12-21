import { ExecutionContext, Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ThrottlerGuard } from "@nestjs/throttler";
import type { Request } from "express";
import type { AppConfig } from "../../config/configuration";
import { SITE_SECRET_HEADER, sameSecret } from "../site-secret";

/** @nestjs/throttler's metadata key for a route's own limit (not exported by the package). */
const OWN_LIMIT = "THROTTLER:LIMIT";

/**
 * The API's rate limit, for everybody but the website's own server.
 *
 * The limit is kept per address, and every request the website makes —
 * each page it draws, each admin screen, each preview — comes from the one
 * address of its server. Counted together they used up the limit while an
 * editor worked in the page builder (21.12): a preview in draft mode reads
 * everything fresh, and the links on the page are drawn again in the
 * background as they come into view, so a few saves a minute spent the 300
 * and the preview answered with an error.
 *
 * The website's server is not a visitor to be slowed down, so a request
 * carrying the site's secret is not counted — except on a route that sets
 * a limit of its own. That is sign-in, whose five a minute are the guard
 * against guessing passwords, and every sign-in arrives through the
 * website's server. Form answers are counted per visitor in FormsService.
 */
@Injectable()
export class SiteThrottlerGuard extends ThrottlerGuard {
  @Inject(ConfigService)
  private readonly config!: ConfigService<{ app: AppConfig }, true>;

  protected override async shouldSkip(context: ExecutionContext): Promise<boolean> {
    if (await super.shouldSkip(context)) return true;
    if (context.getType() !== "http") return false;
    const own = this.throttlers.some((t) =>
      this.reflector.getAllAndOverride<number | undefined>(`${OWN_LIMIT}${t.name ?? "default"}`, [
        context.getHandler(),
        context.getClass(),
      ]),
    );
    if (own) return false;
    const given = context.switchToHttp().getRequest<Request>().headers[SITE_SECRET_HEADER];
    return typeof given === "string" && sameSecret(given, this.config.get("app", { infer: true }).previewSecret);
  }
}
