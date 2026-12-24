import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { MongooseModule } from "@nestjs/mongoose";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";
import { loadConfig, type AppConfig } from "./config/configuration";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { RolesGuard } from "./common/guards/roles.guard";
import { SiteThrottlerGuard } from "./common/guards/site-throttler.guard";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { CopyModule } from "./copy/copy.module";
import { ContentModule } from "./content/content.module";
import { ContentModelModule } from "./content-model/content-model.module";
import { PostsModule } from "./posts/posts.module";
import { CategoriesModule } from "./categories/categories.module";
import { MediaModule } from "./media/media.module";
import { RevisionsModule } from "./revisions/revisions.module";
import { PublishModule } from "./publish/publish.module";
import { SiteModule } from "./site/site.module";
import { FormsModule } from "./forms/forms.module";
import { SearchModule } from "./search/search.module";
import { MailModule } from "./mail/mail.module";
import { LocateModule } from "./locate/locate.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // One validated object rather than loose `process.env` reads, so a
      // missing secret stops the boot with a sentence naming it.
      load: [() => ({ app: loadConfig() })],
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<{ app: AppConfig }, true>) => ({
        uri: config.get("app", { infer: true }).mongoUri,
      }),
    }),
    // A floor under the whole API, for everybody but the website's own server
    // (SiteThrottlerGuard). The sign-in route sets its own, stricter.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    AuthModule,
    UsersModule,
    CopyModule,
    ContentModule,
    ContentModelModule,
    PostsModule,
    CategoriesModule,
    MediaModule,
    RevisionsModule,
    PublishModule,
    SiteModule,
    FormsModule,
    SearchModule,
    MailModule,
    LocateModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: SiteThrottlerGuard },
    // Order matters: authenticate, then check the role.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
