# The clubs portal, as it answered

`clubs.json` is the student-club register from **clubs.ibsu.edu.ge**, the
university's separate clubs site (the one ibsu.edu.ge's "სტუდენტური ცხოვრება"
page links out to), read on 30 Nov 2026. `tools/import-clubs.ts` loads it into
the `clubs` collection.

Every field the portal gives a club is kept:

| portal                                   | here              |
| ---------------------------------------- | ----------------- |
| `/ka/club/<id>`                          | `sourceId`, `sourceUrl` |
| the page title                           | `name`            |
| the listing's filter class (სპორტული …)   | `category`        |
| the paragraph(s) under the title         | `body`            |
| `კლუბის დებულება:` link                   | `charterUrl` (Mafia's is a Drive file; Dance has none) |
| `დარეგისტრირდი …:` link                   | `registrationUrl` |
| the sidebar logo                         | `logoUrl`         |
| საკონტაქტო ინფორმაცია → პრეზიდენტი        | `president`       |
| საკონტაქტო ინფორმაცია → ელ-ფოსტა          | `email` (Cloudflare-obfuscated on the page; decoded) |
| აქტივობები                               | — every club said "none", so there is nothing to keep |

**The English is ours.** The portal's `/en/` pages carry the same Georgian
text untranslated, so the English names, descriptions and transliterated
president names were written for this site. Only the category names had
English on the portal (Sports was untranslated there too).

`id`, `icon` and `accent` are not the portal's: a slug for the record, and the
card's line icon and colour, chosen to fit the site's existing palette.

## The rest of the portal (2 Dec 2026)

The client asked for the whole portal to be folded into the main site, so the
rest of it was read too, by `tools/harvest-clubs-portal.ts`:

| file              | what it is |
| ----------------- | ---------- |
| `news.json`       | all 161 news items (`/ka/news/<id>`): title, date, text, cover, gallery |
| `projects.json`   | all 12 projects; only 4–7, 12 and 13 are real (8–11 are "Test-ს…" copies, 14–15 empty) |
| `pages.json`      | the raw HTML of About, Team, Contact and the four forms |
| `office.json`     | **hand-written**: About/Team/Contact as one record, the Georgian's typos fixed, English added |
| `projects-en.json`| **hand-written**: English for the six real projects |

`tools/import-clubs-portal.ts` loads them: news → posts (`students-life` +
`student-clubs`, 24 skipped as already published by ibsu.edu.ge), projects →
`clubProjects`, office → `clubsOffice`, and the 676 pictures they use → the
bucket under `clubs-portal/`. The forms are not data: their fields are
`src/forms/definitions.ts`.

**The portal stops answering the VM** (HTTP 403 on `/home/productImg/`) after
several hundred downloads, while a laptop still gets 200. The importer's
`--images-from=<dir>` reads pictures fetched elsewhere by their portal file
names; that is how the last six came in.

The footer's "ივენთების კალენდარი" and "წესდება" links were `#` on the portal
itself, so there was nothing behind them to bring over.
