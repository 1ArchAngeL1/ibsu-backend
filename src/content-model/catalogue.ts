/**
 * The content model the API serves, and the one place to correct it.
 *
 * `collections.generated.ts` is written by a tool and overwritten whenever
 * the migration is re-run. Anything hand-decided goes here instead and is
 * merged over the top: a better label, a field the inference read as text
 * that is really a dropdown, a field editors should not see.
 *
 * Keep each patch next to a reason. A patch without one looks like damage
 * the next time somebody regenerates.
 */
import { GENERATED_COLLECTIONS } from "./collections.generated";
import { HOME_PAGE_COLLECTIONS } from "./home-page";
import type { CollectionDef, ContentModel, FieldDef } from "./types";
import { LOCALES, isSystemName, walkFields } from "./types";

interface CollectionPatch {
  label?: string;
  group?: string;
  description?: string;
  /** by field name, including nested ones; see `walkFields` */
  fields?: Record<string, Partial<FieldDef>>;
  /** fields the admin should not render at all */
  hide?: string[];
  /**
   * Fields the inference never saw, because nothing in the migrated
   * content had them. Content imported later does.
   *
   * Keyed by the field they belong inside — `""` for the top level.
   *
   * This one is not cosmetic like the patches above. A field the model
   * does not declare is dropped the moment a record is saved (see
   * `coerceFields`), so an editor who opened a record and pressed save
   * would silently delete it. Anything written into a collection from
   * outside the admin has to be declared here.
   */
  add?: Record<string, FieldDef[]>;
  /**
   * Field names to bring to the top of the form, in this order.
   *
   * The inference orders a collection's fields the way the migrated JSON
   * happened to list them, which is the prototype's order and not an
   * editor's. Anything not named here keeps its place behind those that
   * are — so this says what comes first, and never has to list the rest.
   */
  order?: string[];
  /** see `CollectionDef`; for a generated collection that never had one */
  keyField?: string;
  titleField?: string;
  routes?: string[];
}

/**
 * A programme's own page as ibsu.edu.ge published it (8.12, client: "copy
 * the contents for every programme page"). The old site had one page per
 * teaching language — Management (Georgian-taught), Management
 * (English-taught) — each with its own exam subjects, programme head and
 * PDF, so a programme carries one variant per language it is taught in, and
 * the page shows them as tabs. Each variant is that old page block by
 * block, in both of the site's languages.
 *
 * It lived in a collection of its own, programmeDetails, joined to the
 * catalogue by "level/slug" (9.12): it is part of the programme record now,
 * so adding a programme is one form.
 */
const PROGRAMME_VARIANTS: FieldDef = {
  name: "variants",
  label: "Language versions",
  kind: "array",
  help: "One per teaching language, in the order the tabs show them.",
  fields: [
    {
      name: "lang",
      label: "Taught in",
      kind: "select",
      options: [
        { value: "ka", label: "Georgian" },
        { value: "en", label: "English" },
      ],
    },
    { name: "source", label: "Old-site page", kind: "text", nullable: true, help: "Where this version was copied from." },
    {
      name: "pdf",
      label: "Programme PDF",
      kind: "object",
      nullable: true,
      fields: [
        { name: "ka", label: "Georgian", kind: "text", nullable: true },
        { name: "en", label: "English", kind: "text", nullable: true },
      ],
    },
    {
      name: "page",
      label: "Page",
      kind: "object",
      fields: [
        {
          name: "ka",
          label: "Georgian",
          kind: "array",
          fields: [
            { name: "h", label: "Section heading", kind: "text", nullable: true },
            { name: "sub", label: "Sub-heading", kind: "text", nullable: true },
            { name: "p", label: "Paragraph", kind: "richtext", rows: 4, nullable: true },
            { name: "ul", label: "List", kind: "array", nullable: true, of: { name: "item", label: "Item", kind: "richtext" } },
          ],
        },
        {
          name: "en",
          label: "English",
          kind: "array",
          fields: [
            { name: "h", label: "Section heading", kind: "text", nullable: true },
            { name: "sub", label: "Sub-heading", kind: "text", nullable: true },
            { name: "p", label: "Paragraph", kind: "richtext", rows: 4, nullable: true },
            { name: "ul", label: "List", kind: "array", nullable: true, of: { name: "item", label: "Item", kind: "richtext" } },
          ],
        },
      ],
    },
  ],
};

const NAMED_BY_TITLE = {
  academicCalendar: { titleField: "title" },
  grants: { titleField: "ka" },
};

const PATCHES: Record<string, CollectionPatch> = {
  // called by their names, not by their ids, which the system gives them
  ...(NAMED_BY_TITLE satisfies Record<string, CollectionPatch>),
  /**
   * A course's whole page, as ibsu.edu.ge/ibsu-academy published it (7.12,
   * client: "all the content should be copied"). The fields above it were a
   * digest of each page — two-line trainer notes, a topic list in place of
   * a week-by-week plan — and the client wanted the pages themselves. Block
   * by block, in each language: a section heading, a sub-heading (a lecture
   * within a week), a paragraph or a list. Where a course has it, the site
   * draws this; the digest stays for the course cards and the page's
   * description.
   */
  trainings: {
    add: {
      "": [
        {
          name: "page",
          label: "Course page",
          kind: "object",
          help: "The course page block by block, as the old site published it. When it is filled in, the course page shows this instead of the facts, trainers and topics above.",
          fields: [
            {
        name: "ka",
        label: "Georgian",
        kind: "array",
        fields: [
          { name: "h", label: "Section heading", kind: "text", nullable: true },
          { name: "sub", label: "Sub-heading (a lecture, a lesson)", kind: "text", nullable: true },
          { name: "p", label: "Paragraph", kind: "richtext", rows: 4, nullable: true },
          { name: "ul", label: "List", kind: "array", nullable: true, of: { name: "item", label: "Item", kind: "richtext" } },
        ],
      },
            {
        name: "en",
        label: "English",
        kind: "array",
        fields: [
          { name: "h", label: "Section heading", kind: "text", nullable: true },
          { name: "sub", label: "Sub-heading (a lecture, a lesson)", kind: "text", nullable: true },
          { name: "p", label: "Paragraph", kind: "richtext", rows: 4, nullable: true },
          { name: "ul", label: "List", kind: "array", nullable: true, of: { name: "item", label: "Item", kind: "richtext" } },
        ],
      },
          ],
        },
      ],
    },
  },
  mediaStories: {
    description:
      "The newsroom's 310 stories. The title and excerpt sit under English and Georgian because that is how the prototype stored them — one group per language rather than one field per sentence.",
  },
  mediaBodies: {
    fields: {
      // A body is a list of blocks, each `{ t: "p" | "img", … }`. Only "p"
      // occurs in the migrated stories, so the inference saw a single
      // option; the renderer handles images too, and an editor should be
      // able to add one.
      t: {
        kind: "select",
        label: "Block",
        options: [
          { value: "p", label: "Paragraph" },
          { value: "img", label: "Image" },
          { value: "h", label: "Heading" },
          { value: "quote", label: "Quotation" },
        ],
      },
    },
  },
  /**
   * The real club register (30.11, client), in place of the prototype's
   * nine samples. The eleven clubs came from clubs.ibsu.edu.ge — the
   * university's separate clubs portal, which ibsu.edu.ge's Student life
   * page links out to — by `tools/import-clubs.ts`. Every field the portal
   * gives a club is here: its name, category, description, logo, president,
   * email, charter and registration form, and the page it came from.
   *
   * The prototype's card fields stay. `meets` and `members` are optional
   * now, because the portal has neither and a made-up number is worse than
   * none; the card leaves out what is empty. `icon` and `accent` still dress
   * the card — the icon shows only where a club has no logo.
   *
   * 10.12, client: the clubs office's register (IBSU_Clubs_Management
   * spreadsheet) added four clubs and, for every club, its president's
   * phone and its action plan (სამოქმედო გეგმა), opened from the club's
   * card like the charter. The description is optional since: the four
   * new clubs came with none, and an empty one beats an invented one.
   */
  clubs: {
    label: "Clubs",
    description:
      "The club cards on /student/life — one record per student club, in the order shown. The count of clubs and of categories at the top of the page is counted from these, so adding or archiving a club moves it. The first eleven came from the clubs portal, clubs.ibsu.edu.ge; its English pages were never translated, so the English here was written for this site.",
    order: [
      "id",
      "name",
      "category",
      "body",
      "logo",
      "president",
      "email",
      "phone",
      "registrationUrl",
      "charterUrl",
      "actionPlanUrl",
      "meets",
      "members",
      "icon",
      "accent",
      "sourceUrl",
    ],
    fields: {
      id: {
        label: "Slug",
        help: "A short Latin name for the record, e.g. hiking. Not shown on the site.",
      },
      category: {
        help: "The label over the name — Sports, Educational, Entertainment, Art. The page counts how many different ones there are.",
      },
      body: {
        label: "Description",
        required: false,
        help: "A few sentences about what the club does. Optional: left empty, the card shows the name alone.",
      },
      meets: {
        required: false,
        help: "When the club meets, e.g. Tue & Thu, 18:00. Optional: left empty, the card does not mention it.",
      },
      members: {
        required: false,
        nullable: true,
        help: "Optional: left empty, the card does not show a member count.",
      },
      accent: { label: "Colour", help: "The card's accent: the category label, and the border on hover." },
      icon: {
        help: "Drawn only when the club has no logo.",
        options: [
          { value: "business", label: "Business" },
          { value: "civic", label: "Civic" },
          { value: "debate", label: "Debate" },
          { value: "drama", label: "Drama / theatre" },
          { value: "eco", label: "Eco" },
          { value: "games", label: "Games" },
          { value: "hike", label: "Hiking / outdoors" },
          { value: "language", label: "Language" },
          { value: "media", label: "Media" },
          { value: "music", label: "Music / dance" },
          { value: "sport", label: "Sport" },
          { value: "tech", label: "Tech" },
          { value: "volunteer", label: "Volunteer" },
        ],
      },
    },
    add: {
      "": [
        {
          name: "logo",
          label: "Logo",
          kind: "image",
          nullable: true,
          help: "Shown at the top of the card in place of the icon.",
        },
        {
          name: "president",
          label: "President",
          kind: "text",
          localized: true,
          listColumn: true,
          help: "The student who leads the club.",
        },
        {
          name: "email",
          label: "Email",
          kind: "email",
          help: "Where to write to the club — usually its president's university address.",
        },
        {
          name: "phone",
          label: "Phone",
          kind: "tel",
          help: "The club's contact number, usually its president's, e.g. +995 557 169 538. Shown under the email when the club is opened.",
        },
        {
          name: "registrationUrl",
          label: "Registration form",
          kind: "url",
          help: "The form a student fills in to join. The card's Join button opens it.",
        },
        {
          name: "charterUrl",
          label: "Charter",
          kind: "url",
          help: "The club's charter (დებულება), wherever it is published.",
        },
        {
          name: "actionPlanUrl",
          label: "Action plan",
          kind: "url",
          help: "The club's action plan (სამოქმედო გეგმა), wherever it is published. Opened from the club's card beside the charter.",
        },
        {
          name: "sourceUrl",
          label: "Clubs portal page",
          kind: "url",
          help: "The club's page on clubs.ibsu.edu.ge, where this record was imported from. Not shown on the site.",
        },
      ],
    },
  },
  staffProfiles: {
    /**
     * Named for what an editor comes here looking for. "Staff profiles"
     * sent people to the academy's `lecturers` collection in Applicants,
     * which is a different thing entirely — these are the 125 people behind
     * /staff/<id> and the names on each school's faculty list.
     */
    label: "Lecturer profiles",
    /**
     * What somebody filling a lecturer in needs first, in the order they
     * would ask for it. The prototype's fields — a role, a field of study,
     * a lede, a photograph — are empty on all but three of the 125 and
     * were meeting the editor before the name did.
     */
    order: [
      "id",
      "name",
      "schoolKey",
      "rank",
      "contact",
      "bio",
      "teaching",
      "current",
      "pubs",
      "extra",
    ],
    description:
      "One page per lecturer, at /staff/<id>, linked from each school's faculty list. Three came from the prototype and are complete; 122 were read off the old site's lecturer pages, and most of those hold a name, a rank and an address because the rest of the page was empty there too. The site shows only the sections that have something in them, so filling one in here is what makes it appear. Add, edit and remove them like any other collection.",
    fields: {
      // The inference named these from the prototype's abbreviated keys, so
      // an editor was being asked to fill in "Y", "T" and "V".
      y: { label: "Year" },
      t: { label: "Title" },
      v: { label: "Journal or publisher", help: "Blank on the migrated ones; they carry a link instead." },
      c: { label: "Course" },
      lvl: { label: "Degree", help: "Bachelor's, master's, doctoral — as the course list grouped it." },
      n: { label: "Figure" },
      l: { label: "Caption" },
      d: { label: "Description" },
      bio: {
        label: "Biography",
        // 86 of the 122 migrated profiles have none; the page omits the
        // section rather than showing an empty heading.
        required: false,
        help: "One entry per paragraph.",
      },
      pubs: { label: "Publications", required: false },
      stats: { label: "Figures", required: false },
      research: { label: "Research interests", required: false },
      teaching: { label: "Course catalogue", required: false },
      /**
       * The list shows the first five columns a collection asks for, so
       * asking for a column is choosing what somebody scanning 125 rows
       * sees. Role, Field and the legacy School name are empty on 122 of
       * them — they belonged to the prototype's three — and the id is
       * already under the name in the first cell.
       */
      rank: { listColumn: true },
      id: { listColumn: false },
      role: { listColumn: false },
      field: { listColumn: false },
      /**
       * None of these can be demanded of a new lecturer. The inference
       * marked them required because all three prototype rows had them,
       * but the old site gave us no photographs at all, `schoolHref` is
       * superseded by the School dropdown, and a lecturer who publishes no
       * address has no contact block.
       */
      portrait: {
        required: false,
        nullable: true,
        help: "Optional. Without one the page shows the person's initials, as the faculty cards do.",
      },
      contact: { required: false },
      /**
       * Inside that block, everything is optional too. The prototype's
       * three rows filled all five in, so the inference marked them
       * required and the form put a red asterisk beside a telephone number
       * that 122 lecturers do not publish. Saving never actually enforced
       * it — the asterisk was simply untrue.
       */
      email: { required: false },
      phone: { required: false },
      ext: { required: false, label: "Extension" },
      office: { required: false },
      hours: { required: false, label: "Office hours" },
      // Kept because the prototype's three rows use them, and a field that
      // disappears from the model is a field dropped on save.
      school: {
        label: "School name (legacy)",
        listColumn: false,
        help: "The prototype wrote the school's name here. Use the School dropdown below instead — it is what the page reads.",
      },
      schoolHref: {
        label: "School page (legacy)",
        required: false,
        help: "The prototype's link to a school page. Superseded by the School dropdown; leave it empty.",
      },
    },
    add: {
      // Written by the lecturer import. Declared so the admin can edit
      // them and, more to the point, so saving a record does not drop them.
      "": [
        {
          name: "schoolKey",
          label: "School",
          kind: "select",
          help: "Which school's faculty list this person belongs to, and the page the profile links back to.",
          options: [
            { value: "business", label: "School of Business" },
            { value: "law", label: "Law School" },
            { value: "eduhum", label: "Education & Humanities" },
            { value: "computing", label: "Computer Science" },
            { value: "medicine", label: "Medical School" },
          ],
          listColumn: true,
        },
        {
          name: "rank",
          label: "Rank",
          kind: "select",
          help: "Taken from the school's own lecturer list. The profile page shows it where no role is written.",
          options: [
            { value: "head", label: "Programme head" },
            { value: "professor", label: "Professor" },
            { value: "associate", label: "Associate professor" },
            { value: "assistant", label: "Assistant professor" },
            { value: "affiliatedProfessor", label: "Affiliated professor" },
            { value: "affiliatedAssociate", label: "Affiliated associate professor" },
          ],
        },
        {
          name: "current",
          label: "Teaching this year",
          kind: "array",
          help: "What they are teaching now, in prose. The old pages wrote it as a paragraph per degree rather than a list.",
          of: { name: "item", label: "Paragraph", kind: "textarea", localized: true },
        },
        {
          name: "extra",
          label: "Additional information",
          kind: "array",
          help: "The old profile's last tab. Empty for almost everybody — it held a placeholder there.",
          of: { name: "item", label: "Paragraph", kind: "textarea", localized: true },
        },
        {
          name: "source",
          label: "Imported from",
          kind: "text",
          help: "The page on ibsu.edu.ge this profile was read from. For checking against the original; nothing renders it.",
        },
      ],
      // A migrated publication names no journal but carries a link to the
      // book, which is what the page shows in the venue's place.
      pubs: [
        {
          name: "url",
          label: "Link",
          kind: "text",
          nullable: true,
          help: "Where the publication can be read or bought.",
        },
        {
          /**
           * `g` / `gka`, the sibling pair the rest of this collection
           * spells its languages in (see `t` / `tka` above).
           */
          name: "g",
          label: "Heading",
          kind: "text",
          localized: true,
          siblings: { ka: "gka", en: "g" },
          required: false,
          help: 'The group this one is filed under, as the old profile headed it — "Books", "Articles". Blank for most, and then the page lists them straight through.',
        },
      ],
    },
  },
  events: {
    /**
     * The university's events — 153 of them, read off ibsu.edu.ge
     * (tools/import-events.ts). The collection used to hold the
     * prototype's three invented rows and the fields they needed: a bare
     * day, a month spelled per language, and nothing to say what the
     * event was.
     */
    description:
      "Every event the old site published, each its own record. The date tile's day and month come from the date, in the reader's language, so there is nothing to spell twice.",
    order: ["id", "title", "date", "time", "endTime", "place", "body", "cover", "source"],
    // The prototype wrote the date out as a day and a month-per-language
    // beside the time. The date field says both, and says them in the
    // reader's language rather than in the one an editor typed.
    hide: ["day", "month"],
    fields: {
      time: { required: false, help: "24-hour, Tbilisi time — 15:00." },
      place: { required: false, help: "Where it is held. The old site named one for 23 of the 153; the rest say nothing." },
      title: { listColumn: true },
    },
    add: {
      "": [
        {
          name: "date",
          label: "Date",
          kind: "date",
          required: true,
          listColumn: true,
          help: "The day it falls on, in Tbilisi.",
        },
        {
          name: "endTime",
          label: "Ends",
          kind: "text",
          required: false,
          help: "24-hour, and only where it is known. Left empty for an event that runs past midnight.",
        },
        {
          name: "body",
          label: "Text",
          kind: "textarea",
          localized: true,
          required: false,
          help: "What the event is, as the old site wrote it. A blank line starts a new paragraph.",
        },
        {
          name: "cover",
          label: "Image",
          kind: "image",
          nullable: true,
          required: false,
          help: "The poster. 74 of the migrated events carry one.",
        },
        {
          name: "source",
          label: "Imported from",
          kind: "text",
          required: false,
          help: "The page on ibsu.edu.ge this was read from. For checking against the original; nothing renders it.",
        },
      ],
    },
  },
  documentation: {
    fields: {
      locale: {
        label: "Language",
        help: "Each language has its own list. These are not translations of one another.",
      },
    },
  },
  /**
   * Everything the site says about a programme, in one record (9.12,
   * client: "admins add programmes for bachelor's and master's from the
   * admin, with prices and everything the site shows").
   *
   * It was four collections joined by name: the catalogue row here, its
   * page in programmeDetails (keyed "level/slug"), its Georgian name in the
   * page copy (`programmes.<slug>`), and its fee in tuitionSchools, joined
   * back through programmeTuition by the fee table's short English name. A
   * new programme meant editing all four and getting three joins right.
   * Now the catalogue, the level pages, the school pages, the bachelor's
   * fee table, the master's fee tab, the grants calculator and the
   * exam-subject finder all read this record and nothing else.
   *
   * The slug is stored, where it used to be worked out from the English
   * name, so a programme can be renamed without its address changing.
   * tools/migrate-programmes.ts moved the old records into this shape.
   */
  programmes: {
    label: "Programmes",
    description:
      "Every programme the university runs — bachelor's, master's, doctoral, the MD and teacher training — with everything the site shows about it: its name, school and languages, its fees, the exam subjects that open it, and its own page. A published programme appears in the catalogue, on its level page and school page, in the fee tables and the grants calculator at once.",
    keyField: "slug",
    routes: [
      "/study/catalog",
      "/study/bachelor",
      "/study/master",
      "/study/programmes/[level]/[slug]",
      "/schools/[school]",
      "/applicants/tuition",
      "/applicants/grants-calculator",
      "/applicants/apply",
    ],
    hide: ["href"],
    fields: {
      lvl: { label: "Degree level" },
      name: {
        label: "Name",
        localized: true,
        siblings: { ka: "nameKa", en: "name" },
        help: "As the site shows it, in each language.",
      },
      school: { label: "School", help: "Which school runs it. The school's page lists it." },
      langs: {
        label: "Taught in",
        kind: "multiselect",
        of: undefined,
        options: [
          { value: "ka", label: "Georgian" },
          { value: "en", label: "English" },
        ],
        help: "Each language it is taught in. The fee tables and the catalogue's language columns read this.",
      },
      acc: {
        label: "Accreditation expiry",
        kind: "date",
        required: false,
        nullable: true,
        help: "The dashboard warns as it comes near; the programme page shows it.",
      },
      isNew: { label: "New programme", help: "Shows the \"new\" badge beside it." },
    },
    add: {
      "": [
        {
          name: "slug",
          label: "Address",
          kind: "text",
          required: true,
          listColumn: true,
          help: "Lowercase words joined by dashes, e.g. data-science. The page is /study/programmes/<level>/<this>. Unique within a level; changing it breaks links to the page.",
        },
        {
          name: "shortName",
          label: "Short name",
          kind: "text",
          localized: true,
          nullable: true,
          help: "For the fee tables and the grants calculator, e.g. \"Management\" for \"Business Administration — Management\". Left empty, they use the name.",
        },
        {
          name: "years",
          label: "Length (years)",
          kind: "number",
          nullable: true,
          help: "Left empty, the level's usual length: the tuition rules' default for a bachelor's.",
        },
        {
          name: "ects",
          label: "Credits (ECTS)",
          kind: "number",
          nullable: true,
          help: "Shown on the programme page's at-a-glance card. Left empty, the level's usual figure.",
        },
        {
          name: "qualification",
          label: "Qualification awarded",
          kind: "text",
          localized: true,
          nullable: true,
          help: "The at-a-glance card's line, e.g. \"Bachelor of Business Administration\". Left empty, the level's.",
        },
        {
          name: "fees",
          label: "Tuition fees",
          kind: "object",
          nullable: true,
          help: "Per academic year. A programme with no fee is left out of the fee tables and the grants calculator.",
          fields: [
            {
              name: "gel",
              label: "Fee (GEL)",
              kind: "number",
              nullable: true,
              help: "For students admitted in Georgia — through the national exams for a bachelor's, the master's exams for a master's.",
            },
            {
              name: "gelEnglish",
              label: "Fee for the English-taught version (GEL)",
              kind: "number",
              nullable: true,
              help: "Only where it differs from the fee above. Left empty, the English-taught version costs the same.",
            },
            {
              name: "usd",
              label: "International students (USD)",
              kind: "number",
              nullable: true,
              help: "The university's own figure, not a conversion. Left empty, the programme is not open to international students and the table shows a dash.",
            },
            {
              name: "usdNote",
              label: "Note beside the international fee",
              kind: "text",
              localized: true,
              nullable: true,
              help: "e.g. \"Scholarship up to $1000\".",
            },
            {
              name: "unconfirmed",
              label: "Not confirmed yet",
              kind: "boolean",
              nullable: true,
              help: "Keeps the GEL fee off the programme page and out of the calculator until somebody confirms it.",
            },
          ],
        },
        {
          name: "examSubjects",
          label: "Elective exam subjects",
          kind: "multiselect",
          nullable: true,
          options: [
            { value: "history", label: "History" },
            { value: "civics", label: "Civic education" },
            { value: "geography", label: "Geography" },
            { value: "literature", label: "Literature" },
            { value: "maths", label: "Mathematics" },
            { value: "physics", label: "Physics" },
            { value: "biology", label: "Biology" },
            { value: "chemistry", label: "Chemistry" },
            { value: "art", label: "Art" },
          ],
          help: "Bachelor's and the MD: the third national-exam subjects that open it. /applicants/apply and the programme page list it under each.",
        },
        {
          name: "image",
          label: "Photo",
          kind: "image",
          nullable: true,
          help: "At the head of the programme page. Left empty, the level's photo.",
        },
        PROGRAMME_VARIANTS,
      ],
    },
    order: [
      "name",
      "slug",
      "lvl",
      "school",
      "langs",
      "isNew",
      "acc",
      "fees",
      "shortName",
      "years",
      "ects",
      "qualification",
      "examSubjects",
      "image",
      "variants",
    ],
  },
  /**
   * The subjects and their order stay here; which programmes each opens is
   * now ticked on the programme (`examSubjects`, 9.12), so that a new
   * bachelor's is one form. A subject's label is page copy
   * (`pages.applicantsApply.subjects.items.<key>`), so a new subject needs
   * a message and an option on the programme's field as well as a row.
   */
  /**
   * Each conference as the old site published it (10.12, client: "find the
   * mapped conference on the old website and copy all the content, inner
   * navigation the same"). Those pages are tabs — or, for the sub-sites, a
   * menu — of free text, committees, PDFs and forms, and no two are cut
   * alike, so a section can now simply be text: `rich`, its tab label as
   * the heading and the tag under the hero, its content as edited HTML.
   * The other kinds stay for anything built with them.
   *
   * The old heroes are wide banners (1920×400, 2560×241), so the record
   * carries the photo's own size and the page keeps its proportions rather
   * than blowing a strip up to the tall crop.
   */
  conferences: {
    fields: {
      kind: {
        options: [
          { value: "rich", label: "Text (as the old site had it)" },
          { value: "about", label: "About" },
          { value: "archive", label: "Archive" },
          { value: "boards", label: "Boards" },
          { value: "countdown", label: "Countdown" },
          { value: "dates", label: "Dates" },
          { value: "fees", label: "Fees" },
          { value: "form", label: "Form" },
          { value: "guidelines", label: "Guidelines" },
          { value: "intro", label: "Intro" },
          { value: "links", label: "Links" },
          { value: "numbered", label: "Numbered" },
          { value: "partners", label: "Partners" },
          { value: "schedule", label: "Schedule" },
          { value: "speakers", label: "Speakers" },
          { value: "timeline", label: "Timeline" },
          { value: "topics", label: "Topics" },
        ],
      },
      nav: { help: "The section's tag in the row under the hero — the old site's tab or menu label." },
    },
    add: {
      "": [
        {
          name: "imageWidth",
          label: "Image width (px)",
          kind: "number",
          nullable: true,
          help: "The hero photo's own width. With the height, the page keeps a wide banner's proportions; leave both empty for an ordinary photo.",
        },
        {
          name: "imageHeight",
          label: "Image height (px)",
          kind: "number",
          nullable: true,
        },
      ],
      sections: [
        {
          name: "body",
          label: "Text",
          kind: "richtext",
          localized: true,
          nullable: true,
          help: "For a Text section: the section's content. Leave a language empty to leave the section out of that language's page.",
        },
      ],
    },
  },
  electiveSubjects: {
    description:
      "The third national-exam subjects /applicants/apply offers, in order. Which programmes each one opens is set on the programme itself (Programmes → Elective exam subjects).",
    hide: ["programmes"],
  },
  partners: {
    // The prototype's column names, one letter each.
    fields: {
      c: { label: "Country" },
      ka: { label: "Country (Georgian)" },
      fl: { label: "Flag" },
      r: { label: "Region" },
      u: { label: "Universities" },
    },
  },
  staffOrder: {
    description: "The order profiles appear in. Ids only — edit the profiles themselves above.",
  },

  /**
   * The two feeds the old site's own post types belong to.
   *
   * Each held a dozen prototype samples and a note in the website's
   * accessor saying the real ones were still on WordPress. They are here
   * now, and they brought a body with them — the notices are short, the
   * competitions are not — which neither feed had a field for, because
   * the samples were summaries that linked nowhere.
   */
  announcements: {
    description:
      "The notices on /news/announcements. Carried over from the old site's განცხადებები, which is where the category, the date and the text come from; the finer label and the unit are ours to add.",
    add: {
      "": [
        {
          name: "body",
          label: "Full text",
          kind: "richtext",
          localized: true,
          help: "The notice as the old site published it. The feed shows the summary; this is the whole of it.",
        },
        {
          name: "cover",
          label: "Image",
          kind: "image",
          nullable: true,
        },
        {
          name: "source",
          label: "Imported from",
          kind: "text",
          help: "The page on ibsu.edu.ge this came from. Nothing renders it.",
        },
      ],
    },
    fields: {
      kind: {
        required: false,
        help: "A finer label than the category — \"Exchange · open\". Empty on the imported notices; the chip is left off when it is.",
      },
      unit: { required: false, help: "The school or office this concerns, if any." },
      excerpt: { label: "Summary", help: "What the feed shows under the headline." },
    },
    order: ["id", "category", "date", "title", "excerpt", "body", "kind", "unit", "cover"],
  },

  departments: {
    // The five schools' rows feed a second page now: each school page
    // prints its office's email, extension and room in the sidebar card
    // (the website's src/app/[locale]/schools/[school]/page.tsx). An
    // editor changing an extension here changes it in both places, and
    // the generated description named only /contact.
    description:
      "The contact directory on /contact. The rows whose id is a school key — business, eduhum, computing, law, medicine — are also the contact lines in the sidebar of that school's own page.",
    fields: {
      room: {
        help: "Shown as “Room A309”. Two rooms are written “A312; A314”, the way the old site wrote them.",
      },
    },
  },

  vacancies: {
    description:
      "The positions on /vacancies. Carried over from the old site's ვაკანსიები. An imported competition arrives as one long text in Full text; the summary, requirements and documents beside it are what the page shows when somebody has split it up.",
    add: {
      "": [
        {
          name: "body",
          label: "Full text",
          kind: "richtext",
          localized: true,
          help: "The whole text of the vacancy. Select words and press the paperclip to attach a PDF or a Word file to them.",
        },
        {
          name: "cover",
          label: "Image",
          kind: "image",
          nullable: true,
        },
        {
          name: "source",
          label: "Imported from",
          kind: "text",
          help: "The page on ibsu.edu.ge this came from. Nothing renders it.",
        },
      ],
    },
    fields: {
      // open first: it is what a new one starts as
      status: {
        options: [
          { value: "open", label: "Open" },
          { value: "closed", label: "Closed" },
        ],
        help: "A vacancy whose last date has passed shows as closed by itself.",
      },
      deadline: {
        required: false,
        help: "The last day to apply. The day after, the site shows the vacancy as closed.",
      },
      text: {
        label: "The vacancy",
        required: false,
        help: "Only the title is needed. What else is filled in shows beside the full text.",
      },
      // editors add and remove these under Vacancies, Categories (24.12, client)
      category: { optionsFrom: "vacancyCategories", options: undefined, help: "Add or remove categories under Vacancies, Categories." },
      en: { required: false },
      ka: { required: false },
      // the prototype's finer labels: the page says the category instead, so
      // these are kept where a record has them and not asked for
      categoryLabel: { required: false, system: true },
      type: { required: false, system: true },
      unit: { required: false, label: "School or office", help: "Who is hiring." },
      summary: { required: false },
      requirements: { required: false },
      documents: { required: false },
    },
    order: ["text", "category", "status", "deadline", "body", "cover"],
  },
};

/**
 * Collections the inference never saw, because the content they hold was
 * never in the website's own `src/data` — it was only ever on the old
 * WordPress site.
 *
 * Declared by hand here rather than regenerated, for the reason the file
 * header gives: `collections.generated.ts` is overwritten whenever the
 * migration runs, and this is a hand-decided thing.
 */
const SCHOOL_OPTIONS = [
  { value: "business", label: "Business" },
  { value: "computing", label: "Computing" },
  { value: "eduhum", label: "Eduhum" },
  { value: "law", label: "Law" },
  { value: "medicine", label: "Medicine" },
];

/**
 * The old site's Pages, and the two page types its wp-admin keeps beside
 * them — the last of ibsu.edu.ge's content to come across, and the only
 * group here that nothing on the website renders yet.
 *
 * They are kept as three collections rather than merged into one because
 * that is what they are on the old site and what an editor will look for:
 * `interc` is the Young Scientists conference's own small site, `iro` is the
 * International Relations Office's, and `pages` is everything else. The
 * three carry identical fields, so the shape is written once.
 *
 * A page here has a `path` and a `parent`, which together are the old site's
 * page tree — `/library/trainings/ask-a-librarian` under `/library`. Nothing
 * reads that hierarchy yet; it is kept because recovering it later from
 * nothing is impossible, and because the path is how an editor recognises
 * which page a record is.
 *
 * See `tools/import-wp-pages.ts` for how they were read and what was taken
 * out of the bodies on the way.
 */
const oldSitePages = (
  name: string,
  label: string,
  description: string,
): CollectionDef => ({
  name,
  label,
  group: "Old site",
  kind: "list",
  description,
  titleField: "title",
  keyField: "id",
  sortField: "path",
  sortDirection: "asc",
  tags: [name],
  routes: ["/p/[...slug]"],
  fields: [
    { name: "id", label: "ID", kind: "text", required: true },
    { name: "title", label: "Title", kind: "text", localized: true, listColumn: true },
    {
      name: "path",
      label: "Path on the old site",
      kind: "text",
      listColumn: true,
      help: "Where this page lived on ibsu.edu.ge, and where the new site serves it under /p — /about is at /p/about.",
    },
    /**
     * The page as the website's own sections, built in the admin.
     *
     * Declared `json` and named `blocks`, which is what the website's
     * builder looks for: the field holds a list of blocks of different
     * shapes, and the vocabulary of those shapes belongs to the
     * components that draw them (the website's `src/blocks/registry.ts`),
     * not to a content model that describes records. Declaring it here is
     * what stops `coerceFields` dropping a built page the first time
     * somebody presses save.
     *
     * Empty on every imported page: a page with no blocks renders the
     * `body` markup it arrived with, so all 376 are readable and an
     * editor converts them one at a time.
     */
    {
      name: "blocks",
      label: "The page",
      kind: "json",
      nullable: true,
      help: "Add, reorder and remove the sections this page is built from. While it is empty the page shows the markup it was imported with.",
    },
    {
      name: "parent",
      label: "Parent page",
      kind: "text",
      help: "The ID of the page this sat under, where it sat under one.",
    },
    { name: "date", label: "Published", kind: "date", listColumn: true },
    {
      name: "template",
      label: "Old template",
      kind: "text",
      help: "The theme file that rendered it. An `archive-` or `single-` template means the page was a shell WordPress filled from a loop, which is why a few hold no text.",
    },
    { name: "excerpt", label: "Summary", kind: "textarea", localized: true },
    { name: "body", label: "Body", kind: "richtext", localized: true },
    { name: "cover", label: "Featured image", kind: "image", nullable: true },
    {
      name: "forms",
      label: "Forms it carried",
      kind: "array",
      of: { name: "plugin", label: "Plugin", kind: "text" },
      help: "A form on the old page, by the plugin that rendered it. The fields behind it are not here — the form definitions are the one part of the old wp-admin that needs a login the public API will not give. A page listed here needs its form rebuilt before it is worth publishing.",
    },
    {
      name: "source",
      label: "Imported from",
      kind: "text",
      help: "The full URL on ibsu.edu.ge this came from.",
    },
  ],
});

const OLD_SITE_PAGES: CollectionDef[] = [
  oldSitePages(
    "wpPages",
    "Pages",
    "The 358 pages behind the old site's Pages screen — the library's services, the seasonal schools, each school's programme and lecturer pages, the first-year guide. Georgian only: the old site never held an English half for these.",
  ),
  oldSitePages(
    "intercPages",
    "Interc pages",
    "The nine pages of INTERC, the Young Scientists Conference on Education — its programme, submission rules, boards and dates.",
  ),
  oldSitePages(
    "iroPages",
    "IRO pages",
    "The nine pages of the International Relations Office. The content of the big ones is already here as records — exchange, partners and admission feed /international — and these are the pages they were read out of.",
  ),
];

/** A list of documents, per language: the master's page's catalogues and exam topics. */
const DOCUMENTS_PER_LANGUAGE = (name: string, label: string, help: string): FieldDef => ({
  name,
  label,
  kind: "object",
  help,
  fields: (["ka", "en"] as const).map((locale) => ({
    name: locale,
    label: locale === "ka" ? "Georgian page" : "English page",
    kind: "array" as const,
    fields: [
      { name: "title", label: "Title", kind: "text" as const, required: true },
      { name: "href", label: "File", kind: "file" as const, required: true },
    ],
  })),
});

/**
 * A page of the old site carried over whole (10.12, client): its title and
 * its text as a run of sections, each under the heading the old page gave
 * it. The site draws the headings as the row of tags under the hero that
 * jumps to each section, where the page has one.
 */
const PAGE_SECTIONS: FieldDef = {
  name: "sections",
  label: "Sections",
  kind: "array",
  required: true,
  help: "In page order. Each is a heading and the text under it.",
  fields: [
    {
      name: "id",
      label: "Anchor",
      kind: "text",
      required: true,
      help: "Latin letters and dashes: the section's #address, e.g. publications. Changing it breaks links to it.",
    },
    {
      name: "nav",
      label: "Heading",
      kind: "text",
      localized: true,
      required: true,
      help: "The section's heading, and its tag in the row under the hero.",
    },
    {
      name: "body",
      label: "Text",
      kind: "richtext",
      localized: true,
      nullable: true,
      help: "Leave a language empty to leave the section out of that language's page.",
    },
  ],
};

const sectionedPage = (
  name: string,
  label: string,
  group: string,
  route: string,
  description: string,
): CollectionDef => ({
  name,
  label,
  group,
  kind: "singleton",
  description,
  titleField: "title",
  tags: [name],
  routes: [route],
  fields: [
    { name: "title", label: "Title", kind: "text", localized: true, required: true },
    PAGE_SECTIONS,
  ],
});

const EXTRA_COLLECTIONS: CollectionDef[] = [
  sectionedPage(
    "mobilityPage",
    "Mobility page",
    "Student life",
    "/student/mobility",
    "/student/mobility, as ibsu.edu.ge/mobility/ published it: the rights, the rules, the subject and test-type tables and the questions, in order, each under its own heading. The tables are ordinary tables here; the page styles them.",
  ),
  sectionedPage(
    "cljPage",
    "Contemporary Law Journal page",
    "Research",
    "/research/journals/[id]",
    "The Contemporary Law Journal's page (/research/journals/clj), as ibsu.edu.ge published it: each heading of the old page is a section, and a tag in the row under the title. The English page has a contact section the Georgian one does not; its Georgian text is left empty, so it shows in English only.",
  ),
  {
    /*
     * /study/master was ibsu.edu.ge/programs/masters copied into a data
     * module in the website's repo (8.12) — the one programme page still
     * held in code. Its admission text and documents are here now (9.12);
     * its programme list and its fee tables are not, because they are the
     * master's programmes' own records, so a programme added in the admin
     * shows on both tabs by itself.
     */
    name: "mastersPage",
    label: "Master's page",
    group: "Academics",
    kind: "singleton",
    description:
      "The tabs of /study/master that are not the programmes themselves: the admission text, the programme catalogues, the exam topics and the line under each fee table. The Program tab's list and the Tuition tab's tables are built from the master's programmes (Programmes).",
    titleField: "feesNote",
    tags: ["programmes"],
    routes: ["/study/master"],
    fields: [
      {
        ...PROGRAMME_VARIANTS.fields!.find((field) => field.name === "page")!,
        name: "admission",
        label: "Admission tab",
        help: "Block by block, in each language: headings, sub-headings, paragraphs and lists.",
      },
      DOCUMENTS_PER_LANGUAGE(
        "catalogues",
        "Program catalogues",
        "The PDFs under the programme list on the Program tab.",
      ),
      DOCUMENTS_PER_LANGUAGE(
        "examTopics",
        "Exam topics",
        "The Exam Topics tab: one document per programme, in the order listed.",
      ),
      {
        name: "feesNote",
        label: "Note under each fee table",
        kind: "textarea",
        localized: true,
        nullable: true,
        help: "e.g. the fee for IBSU graduates. Shown under every school's table on the Tuition tab.",
      },
    ],
  },
  {
    name: "schoolGlance",
    label: "School sidebar card",
    group: "Academics",
    kind: "list",
    description:
      "The navy card at the top of each school page's sidebar: the lines of facts in it, and the two buttons under them. One record per school. The contact lines below the buttons are not here — they are the school's row in the contact directory (Departments), so that /contact and the school page cannot disagree.",
    titleField: "school",
    keyField: "school",
    tags: ["schools"],
    routes: ["/schools/[school]"],
    fields: [
      {
        name: "school",
        label: "School",
        kind: "select",
        required: true,
        options: SCHOOL_OPTIONS,
        listColumn: true,
      },
      {
        name: "rows",
        label: "Lines",
        kind: "array",
        help: "One line of the card, in this order. Add, remove and reorder them freely; a card with no lines shows only its buttons.",
        fields: [
          { name: "label", label: "Label", kind: "text", localized: true, required: true },
          {
            name: "value",
            label: "Value",
            kind: "text",
            localized: true,
            nullable: true,
            help: "Left empty when the line is counted from the catalogue below.",
          },
          {
            name: "auto",
            label: "Counted from",
            kind: "select",
            nullable: true,
            options: [
              {
                value: "levels",
                label: "Sum of the /schools page counts",
                // the counts on the school's row on /schools (2.12, client)
              },
              { value: "programmes", label: "Number of programmes in the catalogue" },
              { value: "languages", label: "Teaching languages" },
            ],
            help: "Fills the line in by itself and ignores whatever is typed above. \"Sum of the /schools page counts\" adds up the bachelor's, master's, doctoral (and other) numbers on this school's row of the /schools page — edit those, in Page copy → schools, and this follows. Leave it unset to write the value yourself.",
          },
        ],
      },
      {
        name: "applyLabel",
        label: "Apply button",
        kind: "text",
        localized: true,
        nullable: true,
        help: "Left empty hides the button.",
      },
      { name: "applyHref", label: "Apply button link", kind: "text", nullable: true },
      { name: "brochureLabel", label: "Brochure button", kind: "text", localized: true, nullable: true },
      {
        name: "brochureHref",
        label: "Brochure button link",
        kind: "url",
        nullable: true,
        help: "A file on another site opens in a new tab. Left empty hides the button.",
      },
    ],
  },
  {
    /*
     * clubs.ibsu.edu.ge, the separate clubs portal, folded into the main site
     * (2.12, client). Its news became posts (tools/import-clubs-portal.ts);
     * these are the two kinds of page that are not news.
     */
    name: "clubsOffice",
    label: "Clubs office",
    group: "Student life",
    kind: "singleton",
    description:
      "/student/clubs/about — the Office of Student Extracurricular Activities: what it does, its team and how to reach it. Carried over from the clubs portal's About, Team and Contact pages.",
    titleField: "intro",
    tags: ["clubs"],
    routes: ["/student/clubs/about"],
    fields: [
      { name: "intro", label: "About the office", kind: "richtext", localized: true, required: true },
      {
        name: "team",
        label: "Team",
        kind: "array",
        help: "One card per person, in this order.",
        fields: [
          { name: "name", label: "Name", kind: "text", localized: true, required: true },
          { name: "role", label: "Role", kind: "text", localized: true },
          { name: "email", label: "Email", kind: "email", nullable: true },
          {
            name: "phones",
            label: "Phone numbers",
            kind: "array",
            of: { name: "phone", label: "Phone", kind: "text" },
            help: "An extension in brackets after the switchboard number, as printed: +995 32 2 59 50 05 (174).",
          },
          { name: "photo", label: "Photo", kind: "image", nullable: true },
        ],
      },
      {
        name: "emails",
        label: "Email addresses",
        kind: "array",
        help: "The contact block's addresses, each with what it is for.",
        fields: [
          { name: "label", label: "What it is for", kind: "text", localized: true },
          { name: "email", label: "Email", kind: "email", required: true },
        ],
      },
      {
        name: "phones",
        label: "Phone numbers",
        kind: "array",
        of: { name: "phone", label: "Phone", kind: "text" },
      },
    ],
  },
  {
    name: "clubProjects",
    label: "Club projects",
    group: "Student life",
    kind: "list",
    description:
      "/student/clubs/projects — the projects the clubs office hosted (model UN, youth summits, trainings), newest first. Carried over from the clubs portal's Projects; its test entries were left behind.",
    titleField: "title",
    keyField: "id",
    sortField: "date",
    sortDirection: "desc",
    tags: ["clubs"],
    routes: ["/student/clubs/projects", "/student/clubs/projects/[id]"],
    fields: [
      {
        name: "id",
        label: "ID",
        kind: "text",
        required: true,
        help: "The project's address: /student/clubs/projects/<id>. Letters, digits and dashes.",
      },
      { name: "title", label: "Title", kind: "text", localized: true, required: true, listColumn: true },
      { name: "date", label: "Date", kind: "date", listColumn: true },
      { name: "cover", label: "Cover", kind: "image", nullable: true },
      { name: "body", label: "Text", kind: "richtext", localized: true },
      {
        name: "gallery",
        label: "Photographs",
        kind: "array",
        of: { name: "photo", label: "Photo", kind: "image" },
      },
      {
        name: "source",
        label: "Imported from",
        kind: "text",
        help: "The page on clubs.ibsu.edu.ge this came from.",
      },
    ],
  },
  {
    /*
     * The photographs on the /schools page's rows (2.12, client: the ones
     * ibsu.edu.ge's own /schools/ page uses). They were paths written into
     * the row component; a picture is content, so it is here. Not the
     * school pages' header photos — those are School hero photographs.
     */
    name: "schoolCardImages",
    label: "School photographs on /schools",
    group: "Academics",
    kind: "singleton",
    description:
      "The photograph on each school's row of the /schools page. The big photograph at the top of a school's own page is a separate setting, School hero photographs.",
    titleField: "business",
    tags: ["schools"],
    routes: ["/schools"],
    fields: SCHOOL_OPTIONS.map((school) => ({
      name: school.value,
      label: school.label,
      kind: "image" as const,
      required: true,
    })),
  },
  {
    /*
     * ibsu.edu.ge's law-school page carries a "საერთაშორისო ასოციაციების
     * წევრობა" section under its exchange paragraph — the associations the
     * school belongs to, each with its logo, a paragraph and its website
     * (2.12, client). A logo is a picture an editor has to be able to
     * change, which copy keys cannot hold, so the section is a record per
     * school; its heading stays with the school's other headings, in the
     * page copy. A school with no record, or none of whose associations has
     * a name, shows no section.
     */
    name: "schoolMemberships",
    label: "School memberships",
    group: "Academics",
    kind: "list",
    description:
      "The \"international associations membership\" section of a school page, under its international and exchange section: a short introduction, then one card per association with its logo, a paragraph and a link to its website. One record per school; a school without one shows no section. The section's heading is the school's page copy (headings.memberships), with its other headings.",
    titleField: "school",
    keyField: "school",
    tags: ["schools"],
    routes: ["/schools/[school]"],
    fields: [
      {
        name: "school",
        label: "School",
        kind: "select",
        required: true,
        options: SCHOOL_OPTIONS,
        listColumn: true,
      },
      {
        name: "intro",
        label: "Introduction",
        kind: "richtext",
        localized: true,
        nullable: true,
        help: "The paragraph above the cards. Optional.",
      },
      {
        name: "associations",
        label: "Associations",
        kind: "array",
        help: "One card each, in this order.",
        fields: [
          {
            name: "name",
            label: "Name",
            kind: "text",
            localized: true,
            required: true,
            help: "The card's title, e.g. European Law Faculties Association (ELFA).",
          },
          { name: "logo", label: "Logo", kind: "image", nullable: true },
          { name: "body", label: "Description", kind: "richtext", localized: true, nullable: true },
          {
            name: "url",
            label: "Website",
            kind: "url",
            nullable: true,
            help: "Opens in a new tab. Left empty, the card has no link.",
          },
        ],
      },
    ],
  },
  {
    name: "navigator",
    // What the old site's menu calls it (IBSU ნავიგატორი), so the sidebar
    // mirroring that menu and this screen do not disagree on its name.
    label: "IBSU navigator",
    group: "Applicants",
    kind: "list",
    description:
      "IBSU ნავიგატორი — one entry per programme answering why somebody should choose it. Carried over from the old site; nothing on the new site renders these yet.",
    titleField: "title",
    keyField: "id",
    sortField: "date",
    sortDirection: "desc",
    tags: ["navigator"],
    fields: [
      { name: "id", label: "ID", kind: "text", required: true },
      { name: "title", label: "Title", kind: "text", localized: true, listColumn: true },
      { name: "date", label: "Date", kind: "date", listColumn: true },
      { name: "excerpt", label: "Summary", kind: "textarea", localized: true },
      { name: "body", label: "Full text", kind: "richtext", localized: true },
      { name: "cover", label: "Image", kind: "image", nullable: true },
      {
        name: "source",
        label: "Imported from",
        kind: "text",
        help: "The page on ibsu.edu.ge this came from.",
      },
      {
        name: "tags",
        label: "Tags",
        kind: "array",
        of: { name: "tag", label: "Tag", kind: "text" },
        help: "The terms the old site filed this under. The terms themselves are in Navigator tags.",
      },
    ],
  },
  {
    name: "dreamscapeIssues",
    label: "Dreamscape issues",
    group: "Research",
    kind: "list",
    description:
      "Dreamscape, the creative sister of Vitascope, one record per edition. Shaped exactly like Vitascope issues because the journal page renders the two with the same component — an edition is a year and a PDF, whichever journal it belongs to.",
    titleField: "year",
    keyField: "year",
    sortable: true,
    tags: ["journals", "student"],
    routes: ["/schools/eduhum/journal"],
    fields: [
      { name: "year", label: "Year", kind: "number", required: true, listColumn: true },
      {
        name: "pdf",
        label: "PDF",
        kind: "file",
        required: true,
        help: "The edition itself. The 2024-2026 files are the old site's, on our bucket.",
      },
      {
        name: "cover",
        label: "Cover",
        kind: "image",
        nullable: true,
        help: "Optional. Without one the card shows the journal's name on the school's colour.",
      },
    ],
  },
  ...OLD_SITE_PAGES,
  {
    name: "vacancyCategories",
    label: "Vacancy categories",
    group: "University",
    kind: "list",
    description:
      "The categories on /vacancies: the filter chips over the list, in this order, and what each vacancy says it is. Removing one leaves its vacancies on the page without a category.",
    titleField: "name",
    keyField: "id",
    sortable: true,
    tags: ["vacancies"],
    routes: ["/vacancies"],
    fields: [
      { name: "id", label: "ID", kind: "text" },
      { name: "name", label: "Name", kind: "text", localized: true, required: true, listColumn: true },
      { name: "color", label: "Colour", kind: "color", help: "Of the dot beside the name." },
    ],
  },
  {
    name: "navigatorTags",
    label: "Navigator tags",
    group: "Applicants",
    kind: "list",
    description:
      "The 34 terms the old site filed its navigator entries under — a subject (არქიტექტურა) or a reason to choose IBSU. Renaming one here does not retag the entries: each navigator record carries its tags by name, in its own Tags field.",
    titleField: "name",
    keyField: "id",
    sortField: "name",
    sortDirection: "asc",
    tags: ["navigator"],
    fields: [
      { name: "id", label: "ID", kind: "text", required: true },
      { name: "name", label: "Name", kind: "text", localized: true, listColumn: true },
      {
        name: "slug",
        label: "Slug",
        kind: "text",
        listColumn: true,
        help: "The term's name in the old site's URLs.",
      },
      { name: "description", label: "Description", kind: "textarea", localized: true },
      {
        name: "count",
        label: "Entries",
        kind: "number",
        listColumn: true,
        help: "How many navigator entries the old site had under this term.",
      },
    ],
  },
  {
    /*
     * ibsu.edu.ge/iro/double-degree-programs, brought onto the site (7.12,
     * client): one record per partner university, in the order the page
     * lists them. The live page is an accordion of countries, each a
     * partner's name and link and two paragraphs.
     */
    name: "iroDoubleDegree",
    label: "Double degree programmes",
    group: "International",
    kind: "list",
    description:
      "The partner universities on /international/double-degree, in this order: the country, the university and its website, which IBSU programme it is for, and the text.",
    titleField: "partner",
    keyField: "id",
    sortable: true,
    tags: ["iro"],
    routes: ["/international/double-degree"],
    fields: [
      { name: "id", label: "ID", kind: "text", required: true },
      { name: "country", label: "Country", kind: "text", localized: true, required: true, listColumn: true },
      {
        name: "code",
        label: "Country code",
        kind: "text",
        required: true,
        help: "Two letters, as on a number plate: DE, PT, FR. Shown on the card's badge.",
      },
      { name: "partner", label: "University", kind: "text", required: true, listColumn: true },
      { name: "site", label: "University website", kind: "url" },
      {
        name: "programme",
        label: "IBSU programme",
        kind: "text",
        localized: true,
        required: true,
        help: "Which of our programmes it is for, e.g. \"Master's · Management and Information Technologies\".",
      },
      {
        name: "body",
        label: "Text",
        kind: "array",
        of: { name: "item", label: "Paragraph", kind: "textarea", localized: true },
      },
    ],
  },
  {
    /*
     * The site's menus (16.12, client: WordPress's Appearance → Menus): the
     * main menu behind the burger, three layers deep; the header's links;
     * the quick links panel; and the footer's links, social accounts,
     * phone and email.
     *
     * Each one is a tree of a known shape, edited on the admin's Menus
     * screen, so the fields are `json` rather than a form. A label is
     * either a copy key (`nav.about` — the page's own name, renamed once
     * in Page copy for everywhere) or the editor's own `{ ka, en }`.
     */
    name: "siteMenus",
    label: "Menus",
    group: "Site",
    kind: "singleton",
    hidden: true,
    description: "The main menu, the header links, the quick links and the rows of buttons pages share.",
    titleField: "main",
    tags: [],
    routes: ["/"],
    fields: [
      { name: "main", label: "Main menu", kind: "json", help: "Sections, each with links and groups of links." },
      { name: "header", label: "Header links", kind: "json" },
      { name: "quick", label: "Quick links", kind: "json" },
      // the international office's, the clubs', the library's (24.12); a row
      // nobody changed is not here, and is the site's own (chrome/pageRows.ts)
      { name: "rows", label: "Rows of buttons that pages share", kind: "json" },
      // the footer was here until 24.12 and has a record of its own now
      // (`siteFooter`); still declared so that saving the menus does not take
      // it away from a version of the site that reads it here
      { name: "footer", label: "Footer (before it had its own screen)", kind: "json" },
    ],
  },
  {
    /*
     * The footer, on a screen of its own (24.12, client: "fully manageable
     * from the admin as a separate section — add new items, drag them").
     * Apart from the menus so that publishing one never sends out the
     * other's half-done draft. Its shape is the site's
     * (src/components/chrome/footer.ts) and its editor is /admin/footer.
     */
    name: "siteFooter",
    label: "Footer",
    group: "Site",
    kind: "singleton",
    hidden: true,
    description: "The foot of every page: its columns, social accounts and closing line.",
    titleField: "name",
    tags: [],
    routes: ["/"],
    fields: [
      { name: "logo", label: "Logo", kind: "image", nullable: true },
      { name: "name", label: "Name under the logo", kind: "json" },
      { name: "columns", label: "Columns", kind: "json", help: "Each a heading over links, texts, phones and emails." },
      { name: "connect", label: "Heading over the social accounts", kind: "json" },
      { name: "socials", label: "Social accounts", kind: "json" },
      { name: "closing", label: "Closing line", kind: "json" },
      { name: "legal", label: "Links along the bottom", kind: "json" },
    ],
  },
  {
    /*
     * The university's logo (26.12, client: "I want the website's logo to be
     * editable from the admin"), on the admin's Logo screen. Two pictures,
     * because it stands on dark blue in some places and on white in others;
     * one left empty is the file the site ships with. The sizes are measured
     * by the screen when a picture is chosen, so the header keeps the room it
     * needs. How the site reads it: src/components/chrome/logo.ts there.
     */
    name: "siteLogo",
    label: "Logo",
    group: "Site",
    kind: "singleton",
    hidden: true,
    description: "The logo in the header, the menus, the footer and the loading card.",
    titleField: "light",
    tags: [],
    routes: ["/"],
    fields: [
      { name: "light", label: "Logo on dark blue", kind: "image", nullable: true },
      { name: "lightWidth", label: "Its width", kind: "number", nullable: true },
      { name: "lightHeight", label: "Its height", kind: "number", nullable: true },
      { name: "color", label: "Logo on white", kind: "image", nullable: true },
      { name: "colorWidth", label: "Its width", kind: "number", nullable: true },
      { name: "colorHeight", label: "Its height", kind: "number", nullable: true },
    ],
  },
  {
    /*
     * The site's pages as an editor arranges them (16.12, client: "make the
     * whole website dynamic like WordPress").
     *
     * One record per address. For a page the site draws in code — /about,
     * /schools/[school] — it holds that page's arrangement: which of its
     * designed sections show, in what order, and the blocks an editor has
     * put between them. For any other address it is a page of its own,
     * built from blocks alone, served by the website's catch-all route.
     *
     * The key is the address with its slashes turned to `~` (`about~mission`,
     * `index` for the home page), because a key travels in URL path segments
     * and an encoded slash does not survive every hop.
     *
     * Hidden from the Collections list: the admin's Pages screen is its
     * editor, and the raw JSON form would only be a way to break a page.
     */
    name: "sitePages",
    label: "Site pages",
    group: "Site",
    kind: "list",
    hidden: true,
    description:
      "Every page of the site as an editor arranges it: its sections, their order, the blocks added between them, and its search and sharing details.",
    titleField: "route",
    keyField: "route",
    sortField: "route",
    sortDirection: "asc",
    tags: [],
    routes: ["/[...slug]"],
    fields: [
      { name: "route", label: "Address", kind: "text", required: true, listColumn: true },
      {
        name: "custom",
        label: "Built here",
        kind: "boolean",
        help: "A page made in the page builder, at an address the site does not draw in code. Off for a designed page's arrangement.",
      },
      {
        name: "title",
        label: "Title",
        kind: "text",
        localized: true,
        listColumn: true,
        help: "The page's heading. A page the site draws in code takes its heading from Page copy; this is for pages built here.",
      },
      {
        name: "hero",
        label: "Banner",
        kind: "image",
        nullable: true,
        help: "The photograph behind the heading, for a page built here.",
      },
      {
        name: "seo",
        label: "Search and sharing",
        kind: "object",
        fields: [
          { name: "title", label: "Title in search results", kind: "text", localized: true },
          { name: "description", label: "Description", kind: "textarea", localized: true, rows: 3 },
          { name: "image", label: "Sharing image", kind: "image", nullable: true },
          { name: "noindex", label: "Keep out of search engines", kind: "boolean" },
        ],
      },
      {
        name: "sections",
        label: "Sections",
        kind: "json",
        nullable: true,
        help: "The page's sections in order — the site's own, by name, and the blocks added here, with their content.",
      },
    ],
  },
];

function patch(collection: CollectionDef): CollectionDef {
  const p = PATCHES[collection.name];
  if (!p) return systemNames({ ...collection, fields: [...collection.fields] });

  // A copy, so adding to it cannot append twice if this ever runs again.
  const fields = p.hide
    ? collection.fields.filter((f) => !p.hide!.includes(f.name))
    : [...collection.fields];

  if (p.add) {
    for (const [parent, added] of Object.entries(p.add)) {
      if (parent === "") {
        fields.push(...added.map((field) => ({ ...field })));
        continue;
      }
      let placed = false;
      walkFields(fields, (field) => {
        if (field.name !== parent) return;
        field.fields = [...(field.fields ?? []), ...added.map((f) => ({ ...f }))];
        placed = true;
      });
      if (!placed) {
        throw new Error(
          `catalogue: ${collection.name} has no field "${parent}" to add ${added
            .map((f) => f.name)
            .join(", ")} to.`,
        );
      }
    }
  }

  if (p.order) {
    const named = p.order
      .map((name) => fields.find((field) => field.name === name))
      .filter((field): field is FieldDef => field !== undefined);
    const rest = fields.filter((field) => !named.includes(field));
    fields.length = 0;
    fields.push(...named, ...rest);
  }

  if (p.fields) {
    walkFields(fields, (field) => {
      const override = p.fields![field.name];
      if (override) Object.assign(field, override);
    });
  }

  return systemNames({
    ...collection,
    label: p.label ?? collection.label,
    group: p.group ?? collection.group,
    description: p.description ?? collection.description,
    keyField: p.keyField ?? collection.keyField,
    titleField: p.titleField ?? collection.titleField,
    routes: p.routes ?? collection.routes,
    fields,
  });
}

/**
 * Marks what the system names for itself: a record's `id` or `slug`, the
 * `id` of a section inside one, and the address an import came from. Not
 * where that name is all the record has to be called by — an elective
 * subject is its key.
 */
function systemNames(collection: CollectionDef): CollectionDef {
  walkFields(collection.fields, (field, path) => {
    const top = path.length === 1;
    const name = field.kind === "text" && isSystemName(field.name) && !(top && field.name === collection.titleField);
    const origin = top && field.kind === "text" && field.name === "source";
    if (name || origin) Object.assign(field, { system: true, required: false });
  });
  return collection;
}

/**
 * Generated collections whose content moved into another and which the
 * site no longer reads. Their records stay in Mongo, untouched, so nothing
 * is lost; the admin just stops offering a screen that edits nothing.
 *
 *   programmeDetails, programmeTuition, tuitionSchools → programmes (9.12):
 *   a programme's page, its fee and the join between them are fields of
 *   the programme now. See the `programmes` patch.
 *
 *   homeNews, scientificNews, deskStories, deskTags, schoolNews, iroNews →
 *   the posts (24.12): every news list on the site is a post category now
 *   (site: src/data/news.ts). These held the prototype's invented stories,
 *   and iroNews a copy of 292 posts that are in Posts themselves.
 *
 *   schoolFacultyCards → schoolFacultyRoster (19.11): thirty invented
 *   people, replaced by the schools' real lists.
 */
const RETIRED = new Set([
  "programmeDetails",
  "programmeTuition",
  "tuitionSchools",
  "homeNews",
  "scientificNews",
  "deskStories",
  "deskTags",
  "schoolNews",
  "iroNews",
  "schoolFacultyCards",
]);

/** The model, patched, with the hand-declared collections after it. */
export const COLLECTIONS: CollectionDef[] = [
  ...GENERATED_COLLECTIONS.filter((collection) => !RETIRED.has(collection.name)),
  ...EXTRA_COLLECTIONS,
  ...HOME_PAGE_COLLECTIONS,
].map(patch);

export const CONTENT_MODEL: ContentModel = {
  locales: LOCALES,
  collections: COLLECTIONS,
};

const BY_NAME = new Map(COLLECTIONS.map((c) => [c.name, c]));

export function findCollection(name: string): CollectionDef | undefined {
  return BY_NAME.get(name);
}

/** The sidebar: groups in the order they first appear, collections within. */
export function collectionGroups(): { group: string; collections: CollectionDef[] }[] {
  const groups: { group: string; collections: CollectionDef[] }[] = [];
  for (const collection of COLLECTIONS) {
    // A collection with a screen of its own (Pages, Menus) is not listed
    // again as a raw form under Collections.
    if (collection.hidden) continue;
    let group = groups.find((g) => g.group === collection.group);
    if (!group) {
      group = { group: collection.group, collections: [] };
      groups.push(group);
    }
    group.collections.push(collection);
  }
  return groups;
}
