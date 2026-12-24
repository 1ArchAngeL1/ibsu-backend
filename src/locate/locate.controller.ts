import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { LocateService } from "./locate.service";

export class LocateDto {
  /** the text pointed at, narrowest reading first */
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(4000, { each: true })
  texts!: string[];

  /** the copy the section reads, whose entries are likelier than a namesake elsewhere */
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  namespaces!: string[];

  @IsIn(["ka", "en"])
  locale!: "ka" | "en";

  /** the slug of the post the text links to, where it does */
  @IsOptional()
  @IsString()
  @MaxLength(400)
  post?: string;
}

/** POST /locate — what holds a text on the page. For the signed-in only; it reads drafts. */
@Controller("locate")
export class LocateController {
  constructor(private readonly locateService: LocateService) {}

  @Post()
  @HttpCode(200)
  locate(@Body() body: LocateDto) {
    return this.locateService.locate(body);
  }
}
