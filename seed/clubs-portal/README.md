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
