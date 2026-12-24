import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PublishService } from "./publish.service";

/**
 * Collections whose records the website shows differently once a date in
 * them has passed: an event that has been, a vacancy that has closed.
 */
const DATED = ["events", "vacancies", "studentVacancies", "mobilityCalls", "seasonalSchools", "masterclasses"];

/** Today where the university is, as YYYY-MM-DD — the site's own reckoning (src/data/today.ts). */
export function tbilisiDay(at = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tbilisi", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/**
 * Midnight, for the website.
 *
 * Its pages are drawn once and kept until something is published, so "has
 * this passed?" was answered on the day the page was drawn and stayed that
 * way (24.12, client: "when the event's date is less than the current date
 * it should automatically show as disabled"). When the day turns over in
 * Tbilisi the site is told that everything dated is out of date, exactly as
 * if somebody had published it, and draws those pages anew.
 *
 * Once after starting as well: a midnight may have passed while this was
 * down. If the site cannot be reached it is asked again a minute later.
 */
@Injectable()
export class DayService implements OnModuleInit, OnModuleDestroy {
  private clock?: NodeJS.Timeout;
  private told: string | null = null;

  constructor(private readonly publisher: PublishService) {}

  onModuleInit(): void {
    this.clock = setInterval(() => void this.look(), 60_000);
    this.clock.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.clock);
  }

  async look(day = tbilisiDay()): Promise<boolean> {
    if (day === this.told) return false;
    if (await this.publisher.revalidate(DATED.map((name) => PublishService.tagFor(name)))) this.told = day;
    return true;
  }
}
