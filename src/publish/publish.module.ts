import { Module } from "@nestjs/common";
import { DayService } from "./day.service";
import { PublishService } from "./publish.service";

@Module({
  providers: [PublishService, DayService],
  exports: [PublishService],
})
export class PublishModule {}
