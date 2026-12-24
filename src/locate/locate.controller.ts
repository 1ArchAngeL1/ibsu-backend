import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, MaxLength, ValidateNested } from "class-validator";
import { LocateService } from "./locate.service";

/** A picture or link that came out of a record: which collection, and what it is known by. */
export class RefDto {
  /** the collection's name, or `posts` */
  @IsString()
  @MaxLength(100)
  collection!: string;

  /** the record's key, or the post's slug, where the address says it */
  @IsOptional()
  @IsString()
  @MaxLength(400)
  key?: string;

  /** the address itself, held somewhere in the record */
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  address?: string;
}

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

  /** the last part of the page's address: on a page that shows one record, that record's key */
  @IsOptional()
  @IsString()
  @MaxLength(400)
  page?: string;

  /** what was pointed at, where it is a record's and not the page's */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => RefDto)
  refs?: RefDto[];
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
