import { Controller, Get, Query } from "@nestjs/common";
import { Public } from "../common/decorators/public.decorator";
import { SearchService, type SearchKind } from "./search.service";

const KINDS: SearchKind[] = ["post", "event", "staff", "story"];

/** GET /search?q=…&locale=ka|en&limit=&skip=&kind= — the website's search over its content */
@Controller("search")
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  @Public()
  find(
    @Query("q") q?: string,
    @Query("locale") locale?: string,
    @Query("limit") limit?: string,
    @Query("skip") skip?: string,
    @Query("kind") kind?: string,
  ) {
    return this.search.search(
      (q ?? "").slice(0, 120),
      locale === "en" ? "en" : "ka",
      Number(limit) || 20,
      Number(skip) || 0,
      KINDS.includes(kind as SearchKind) ? (kind as SearchKind) : undefined,
    );
  }
}
