/**
 * The clubs office's application forms, ported from clubs.ibsu.edu.ge
 * (2.12, client): join a club, start a club, an activity application and a
 * goods request. The portal submitted them into its own back office; here
 * they are stored as submissions and read in the admin (Forms → Entries).
 *
 * The fields are the portal's, in its order and with its Georgian labels;
 * the English is ours, as the portal's /en/ pages were untranslated. Three
 * things were put right on the way:
 *
 *   - Faculty: the portal listed faculties that no longer exist under those
 *     names. It is the five schools now, the same keys the site uses.
 *   - Club: the portal kept its own list in the form. It is read from the
 *     club register instead, so a new club can be joined the day it is added.
 *   - The start form's list of members was headed "საჭირო მასალები და
 *     მომსახურება" (materials and services) — copied from the activity form;
 *     its columns are a student number and a name. It is headed for what it
 *     asks for.
 *
 * Kept in code rather than in the admin: a form's fields are what its
 * submissions are read against, and an editor renaming one would orphan
 * every answer already given to it.
 */

import type { FormStyle } from "./style";

export type L = { ka: string; en: string };

export interface Option {
  value: string;
  label: L;
}

/** How much of the form's row a field takes. */
export type Width = "full" | "half" | "third" | "twoThirds";

export const INPUT_KINDS = [
  "text",
  "email",
  "tel",
  "number",
  "date",
  "time",
  "textarea",
  "select",
  "radio",
  "checkbox",
  "url",
  "file",
  "consent",
  "hidden",
] as const;
export type InputKind = (typeof INPUT_KINDS)[number];

export interface InputDef {
  name: string;
  label: L;
  kind: InputKind;
  required?: boolean;
  options?: Option[];
  /**
   * `file` only: the extensions the input offers (".pdf,.doc,.docx"). The
   * API takes PDF and Word files whatever this says — see FILE_TYPES.
   */
  accept?: string;
  /**
   * options read at request time instead of written here: the club
   * register, the five schools, or ones the page drawing the form hands it
   * (the masterclasses on offer) — those are taken as typed
   */
  optionsFrom?: "clubs" | "schools" | "page";
  placeholder?: L;
  /** a short line under the label */
  help?: L;
  /** forms made in the admin: how much of the row it takes (full when unset) */
  width?: Width;
  /** a starting value — a hidden field's whole value */
  default?: string;
  /** `consent` only: the sentence beside the tick box */
  text?: L;
  /** radio and checkbox: in a row, as buttons, or one under another */
  display?: "list" | "pills" | "column";
  /** `number` only: exactly this many digits (11 for a personal ID) */
  digits?: number;
  /** a class on the field's box, for the form's custom CSS */
  className?: string;
}

/**
 * Something a form shows but nobody answers: a heading that breaks a long
 * form into parts (`section`) or a passage of text (`html`). Forms made in
 * the admin only.
 */
export interface DisplayDef {
  kind: "section" | "html";
  name: string;
  /** the section's heading */
  label?: L;
  /** the passage, as HTML, or the line under a section's heading */
  text?: L;
  width?: Width;
  className?: string;
}

/** Several inputs under one heading, answered as one object. */
export interface GroupDef {
  kind: "group";
  name: string;
  label: L;
  fields: InputDef[];
  className?: string;
}

/** A table the applicant adds rows to, answered as a list of objects. */
export interface RowsDef {
  kind: "rows";
  name: string;
  label: L;
  required?: boolean;
  columns: InputDef[];
  /** the button that adds a row */
  addLabel: L;
  className?: string;
}

export type FieldDef = InputDef | GroupDef | RowsDef | DisplayDef;

export const isDisplay = (field: FieldDef): field is DisplayDef =>
  field.kind === "section" || field.kind === "html";

export interface FormDef {
  id: string;
  title: L;
  intro: L;
  fields: FieldDef[];
  submit: L;
  /** shown in place of the form once it is sent */
  thanks: L;
  /** made in the admin (Forms), rather than here */
  editable?: boolean;
  /** forms made in the admin: what happens once it is sent */
  confirmation?: { type: "message" | "page" | "url"; url?: string; after: "hide" | "reset" };
  /** set when the form takes no answers now — not open yet, closed, or full */
  closed?: L | null;
  /**
   * forms made in the admin: when it takes answers. The page is cached, so
   * the browser checks this against its own clock; the API checks it again
   * on every answer.
   */
  schedule?: { start: string; end: string; pending: L; expired: L } | null;
  /** how it looks (style.ts) */
  style?: FormStyle;
  /** a line of small print under the button */
  footnote?: L;
}

const req = true;

const YEARS: Option[] = [
  { value: "BA1", label: { ka: "B.A. 1 (პირველკურსელი)", en: "B.A. 1 (first year)" } },
  { value: "BA2", label: { ka: "B.A. 2 (მეორეკურსელი)", en: "B.A. 2 (second year)" } },
  { value: "BA3", label: { ka: "B.A. 3 (მესამეკურსელი)", en: "B.A. 3 (third year)" } },
  { value: "BA4", label: { ka: "B.A. 4 (მეოთხეკურსელი)", en: "B.A. 4 (fourth year)" } },
  { value: "MA1", label: { ka: "M.A. 1", en: "M.A. 1" } },
  { value: "MA2", label: { ka: "M.A. 2", en: "M.A. 2" } },
  { value: "PhD1", label: { ka: "Ph.D. 1", en: "Ph.D. 1" } },
  { value: "PhD2", label: { ka: "Ph.D. 2", en: "Ph.D. 2" } },
  { value: "PhD3", label: { ka: "Ph.D. 3", en: "Ph.D. 3" } },
];

/** The five schools, keyed as the site keys them. */
export const SCHOOLS: Option[] = [
  { value: "business", label: { ka: "ბიზნესის სკოლა", en: "School of Business" } },
  {
    value: "eduhum",
    label: {
      ka: "განათლების, ჰუმანიტარული და სოციალური მეცნიერებების სკოლა",
      en: "School of Education, Humanities and Social Sciences",
    },
  },
  {
    value: "computing",
    label: {
      ka: "კომპიუტერული მეცნიერებისა და არქიტექტურის სკოლა",
      en: "School of Computer Science and Architecture",
    },
  },
  {
    value: "law",
    label: {
      ka: "სამართლისა და სახელმწიფო მმართველობის სკოლა",
      en: "School of Law and Public Governance",
    },
  },
  { value: "medicine", label: { ka: "მედიცინის სკოლა", en: "School of Medicine" } },
];

const person = (name: string, label: L): GroupDef => ({
  kind: "group",
  name,
  label,
  fields: [
    { name: "name", label: { ka: "სახელი გვარი", en: "Full name" }, kind: "text", required: req },
    { name: "phone", label: { ka: "მობილური", en: "Mobile" }, kind: "tel", required: req },
    { name: "email", label: { ka: "ელ-ფოსტა", en: "Email" }, kind: "email", required: req },
  ],
});

export const FORMS: FormDef[] = [
  {
    id: "join",
    title: { ka: "კლუბში გაწევრიანება", en: "Join a club" },
    intro: {
      ka: "შეავსე ფორმა და კლუბის ხელმძღვანელობა დაგიკავშირდება.",
      en: "Fill in the form and the club will get in touch with you.",
    },
    fields: [
      { name: "studentId", label: { ka: "სტუდენტური ნომერი", en: "Student ID" }, kind: "text", required: req },
      { name: "club", label: { ka: "კლუბი", en: "Club" }, kind: "select", required: req, optionsFrom: "clubs" },
      { name: "name", label: { ka: "სახელი გვარი", en: "Full name" }, kind: "text", required: req },
      { name: "school", label: { ka: "სკოლა", en: "School" }, kind: "select", required: req, optionsFrom: "schools" },
      { name: "phone", label: { ka: "მობილური", en: "Mobile" }, kind: "tel", required: req },
      { name: "year", label: { ka: "სწავლების წელი", en: "Year of study" }, kind: "select", required: req, options: YEARS },
      { name: "email", label: { ka: "ელ-ფოსტა", en: "Email" }, kind: "email", required: req },
      { name: "programme", label: { ka: "პროგრამა", en: "Programme" }, kind: "text", required: req },
      { name: "gpa", label: { ka: "GPA", en: "GPA" }, kind: "text" },
    ],
    submit: { ka: "გაგზავნა", en: "Send" },
    thanks: {
      ka: "განაცხადი მიღებულია. კლუბი მალე დაგიკავშირდება.",
      en: "Your application has been received. The club will be in touch soon.",
    },
  },
  {
    id: "start",
    title: { ka: "კლუბის დაარსება", en: "Start a club" },
    intro: {
      ka: "კლუბის დაარსების მოთხოვნას განიხილავს სტუდენტთა ექსტრაკურიკულური აქტივობების მართვის სამსახური.",
      en: "Requests to start a club are reviewed by the Office of Student Extracurricular Activities.",
    },
    fields: [
      { name: "clubName", label: { ka: "დასაარსებელი კლუბის სახელი", en: "Name of the club" }, kind: "text", required: req },
      {
        name: "members",
        label: {
          ka: "რეგისტრაციის მომენტისათვის არსებული პოტენციური წევრების რაოდენობა",
          en: "Number of prospective members at registration",
        },
        kind: "number",
        required: req,
      },
      person("president", { ka: "პრეზიდენტი", en: "President" }),
      person("vicePresident", { ka: "ვიცე პრეზიდენტი", en: "Vice president" }),
      { name: "mission", label: { ka: "კლუბის მიზანი და მისია", en: "The club's aim and mission" }, kind: "textarea", required: req },
      {
        name: "planYear",
        label: { ka: "სამოქმედო გეგმის აკადემიური წელი", en: "Academic year of the action plan" },
        kind: "text",
        required: req,
        placeholder: { ka: "მაგ. 2026–2027", en: "e.g. 2026–2027" },
      },
      { name: "plan", label: { ka: "კლუბის სამოქმედო გეგმა", en: "The club's action plan" }, kind: "textarea", required: req },
      {
        name: "logo",
        label: { ka: "კლუბის ლოგო", en: "Club logo" },
        kind: "radio",
        required: req,
        options: [
          { value: "yes", label: { ka: "არსებობს", en: "We have one" } },
          { value: "no", label: { ka: "არ არსებობს", en: "We don't have one" } },
        ],
      },
      {
        kind: "rows",
        name: "founders",
        label: { ka: "დამფუძნებელი წევრები", en: "Founding members" },
        required: req,
        addLabel: { ka: "წევრის დამატება", en: "Add a member" },
        columns: [
          { name: "studentId", label: { ka: "სტუდენტური ნომერი", en: "Student ID" }, kind: "text", required: req },
          { name: "name", label: { ka: "სახელი გვარი", en: "Full name" }, kind: "text", required: req },
        ],
      },
    ],
    submit: { ka: "გაგზავნა", en: "Send" },
    thanks: {
      ka: "მოთხოვნა მიღებულია. სამსახური დაგიკავშირდებათ.",
      en: "Your request has been received. The office will be in touch.",
    },
  },
  {
    id: "activity",
    title: { ka: "აქტივობის განაცხადი", en: "Activity application" },
    intro: {
      ka: "კლუბის ან სტუდენტური აქტივობის დაგეგმვისას შეავსე განაცხადი წინასწარ.",
      en: "Planning an event for a club or for students? Send the application ahead of time.",
    },
    fields: [
      { name: "title", label: { ka: "აქტივობის სახელი და ტიპი", en: "Name and kind of activity" }, kind: "text", required: req },
      { name: "dateFrom", label: { ka: "თარიღი — დან", en: "Date — from" }, kind: "date", required: req },
      { name: "dateTo", label: { ka: "თარიღი — მდე", en: "Date — to" }, kind: "date", required: req },
      { name: "timeStart", label: { ka: "დასაწყისი", en: "Starts at" }, kind: "time", required: req },
      { name: "timeEnd", label: { ka: "დასასრული", en: "Ends at" }, kind: "time", required: req },
      { name: "type", label: { ka: "აქტივობის ტიპი", en: "Type of activity" }, kind: "text", required: req },
      { name: "purpose", label: { ka: "აქტივობის მიზანი", en: "Purpose" }, kind: "textarea", required: req },
      { name: "organizer", label: { ka: "ორგანიზატორი პირი/ოფისი/კლუბი", en: "Organizing person, office or club" }, kind: "text", required: req },
      { name: "organizers", label: { ka: "ორგანიზატორი პირ(ებ)ი", en: "Organizer(s)" }, kind: "text", required: req },
      {
        kind: "group",
        name: "contact",
        label: { ka: "მთავარი ორგანიზატორის საკონტაქტო ინფორმაცია", en: "Lead organizer's contact details" },
        fields: [
          { name: "phone", label: { ka: "მობილური", en: "Mobile" }, kind: "tel", required: req },
          { name: "email", label: { ka: "ელ-ფოსტა", en: "Email" }, kind: "email", required: req },
        ],
      },
      {
        kind: "group",
        name: "participants",
        label: { ka: "მონაწილეთა რაოდენობა", en: "Number of participants" },
        fields: [
          { name: "students", label: { ka: "სტუდენტი", en: "Students" }, kind: "number", required: req },
          { name: "staff", label: { ka: "სტაფი", en: "Staff" }, kind: "number", required: req },
          { name: "guests", label: { ka: "სტუმარი", en: "Guests" }, kind: "number", required: req },
        ],
      },
      {
        kind: "rows",
        name: "materials",
        label: { ka: "საჭირო მასალები და მომსახურება", en: "Materials and services needed" },
        addLabel: { ka: "სტრიქონის დამატება", en: "Add a row" },
        columns: [
          { name: "type", label: { ka: "ტიპი", en: "Type" }, kind: "text", required: req },
          { name: "item", label: { ka: "დავალება/ელემენტი/მომსახურება", en: "Task, item or service" }, kind: "text", required: req },
          { name: "date", label: { ka: "თარიღი", en: "Date" }, kind: "date" },
          { name: "time", label: { ka: "დრო", en: "Time" }, kind: "time" },
        ],
      },
      { name: "budget", label: { ka: "განსაზღვრული ბიუჯეტი", en: "Budget" }, kind: "text", required: req },
      { name: "applicant", label: { ka: "თქვენი სახელი და გვარი", en: "Your full name" }, kind: "text", required: req },
    ],
    submit: { ka: "გაგზავნა", en: "Send" },
    thanks: {
      ka: "განაცხადი მიღებულია. სამსახური დაგიკავშირდებათ.",
      en: "Your application has been received. The office will be in touch.",
    },
  },
  {
    id: "goods",
    title: { ka: "საქონლის მოთხოვნა", en: "Goods request" },
    intro: {
      ka: "კლუბისთვის ან აქტივობისთვის საჭირო ნივთების მოთხოვნა.",
      en: "Request the things a club or an activity needs.",
    },
    fields: [
      { name: "unit", label: { ka: "განმცხადებელი ერთეული", en: "Requesting unit" }, kind: "text", required: req },
      { name: "name", label: { ka: "სახელი და გვარი", en: "Full name" }, kind: "text", required: req },
      {
        kind: "rows",
        name: "items",
        label: { ka: "მოთხოვნილი საქონელი", en: "Goods requested" },
        required: req,
        addLabel: { ka: "სტრიქონის დამატება", en: "Add a row" },
        columns: [
          { name: "item", label: { ka: "აღწერა და ოდენობა", en: "Description and quantity" }, kind: "text", required: req },
          { name: "reason", label: { ka: "მიზეზი", en: "Reason" }, kind: "text", required: req },
          { name: "spec", label: { ka: "მახასიათებლები და მიახლოებითი ფასი", en: "Specification and approximate price" }, kind: "text", required: req },
          { name: "received", label: { ka: "მიღებული რაოდენობა", en: "Quantity received" }, kind: "text" },
        ],
      },
    ],
    submit: { ka: "გაგზავნა", en: "Send" },
    thanks: {
      ka: "მოთხოვნა მიღებულია. სამსახური დაგიკავშირდებათ.",
      en: "Your request has been received. The office will be in touch.",
    },
  },
];

/* ------------------------------------------------------------------ */
/* The conferences' registration forms                                  */

/**
 * Each conference's registration, as its old page asked for it (10.12,
 * client: "a registration button in the page's navigation bar that opens
 * a modal with the same inputs as it was"). The fields are the old
 * forms' — Contact Form 7, Fluent Forms and ARForms on ibsu.edu.ge and the
 * two sub-sites — with their labels as written there, in English on the
 * Georgian pages too where the old form was English there; a `*` on the
 * old label is `required` here. An upload is a `file` field: the site
 * sends the file first (FormsService.upload) and the answer carries its
 * address.
 *
 * The answers land beside the clubs' in the admin (Forms → Entries), under
 * each form's title, and are emailed only if a notification is set up there.
 */
const en = (text: string): L => ({ ka: text, en: text });
const ABSTRACT = ".pdf,.doc,.docx";
const YES_NO: Option[] = [
  { value: "yes", label: { ka: "Yes", en: "Yes" } },
  { value: "no", label: { ka: "No", en: "No" } },
];
const thanks: L = {
  ka: "გმადლობთ — რეგისტრაცია მიღებულია. ორგანიზატორები დაგიკავშირდებიან ელ-ფოსტით.",
  en: "Thank you — your registration has been received. The organisers will be in touch by email.",
};
const submit: L = { ka: "გაგზავნა", en: "Submit" };

export const CONFERENCE_FORMS: FormDef[] = [
  {
    // CF7 #45803 on /research/scientific-conferences/american-studies/
    id: "conf-american-studies",
    title: { ka: "რეგისტრაცია — ამერიკისმცოდნეობის კონფერენცია", en: "Registration — American Studies Conference" },
    intro: { ka: "", en: "" },
    fields: [
      { name: "name", label: en("Name"), kind: "text", required: req },
      { name: "surname", label: en("Surname"), kind: "text", required: req },
      { name: "email", label: en("Email"), kind: "email", required: req },
      {
        name: "coAuthors",
        label: en("Co-Author(s) Name (List the names of ALL co-author(s) name, Separate each person with a comma (,)."),
        kind: "text",
        required: req,
      },
      { name: "coAuthorsAttending", label: en("Will the co-author(s) be attending the conference?"), kind: "radio", options: YES_NO },
      { name: "title", label: en("Title of Paper"), kind: "text", required: req },
      {
        name: "affiliation",
        label: en("Institutional Affiliation (What is the name of the institution, School, University you're CURRENTLY associated with?"),
        kind: "text",
        required: req,
      },
      { name: "country", label: en("Country"), kind: "text", required: req },
      {
        name: "abstract",
        label: en("Upload Abstract File (Should be in following formats (docx. doc. or pdf )"),
        kind: "file",
        accept: ABSTRACT,
        required: req,
      },
    ],
    submit,
    thanks,
  },
  {
    // CF7 #45813 (Georgian page) / #45816 (English page); the Georgian one
    // asked for one more address and only Word files, so it is the fuller
    // of the two that is kept, with PDF allowed as the English one did
    id: "conf-student",
    title: { ka: "რეგისტრაცია — სტუდენტური კონფერენცია", en: "Registration — Student Conference" },
    intro: { ka: "", en: "" },
    fields: [
      { name: "name", label: { ka: "სახელი, გვარი", en: "Name, Surname" }, kind: "text", required: req },
      { name: "university", label: { ka: "უნივერსიტეტის დასახელება (სადაც სწავლობთ)", en: "Name of Your University" }, kind: "text", required: req },
      {
        name: "level",
        label: {
          ka: "რომელი საფეხურის სტუდენტი ხართ (ბაკალავრიატი, მაგისტრატურა, დოქტორანტურა)",
          en: "Are You a BA, MA, or PhD Student?",
        },
        kind: "text",
        required: req,
      },
      { name: "school", label: { ka: "სკოლა (ფაკულტეტი)", en: "School (Faculty)" }, kind: "text", required: req },
      { name: "programme", label: { ka: "პროგრამა", en: "Program" }, kind: "text", required: req },
      { name: "title", label: { ka: "მოხსენების სათაური", en: "Name of Your Article" }, kind: "text", required: req },
      {
        name: "supervisor",
        label: { ka: "მეცნიერ-ხელმძღვანელის სახელი, გვარი, სტატუსი", en: "Name, Surname, Status of Scientist-Head" },
        kind: "text",
        required: req,
      },
      { name: "email", label: { ka: "ელ-ფოსტა", en: "Email" }, kind: "email", required: req },
      {
        name: "emailAuthors",
        label: {
          ka: "ელ-ფოსტა (სავალდებულოა ავტორისა და თანაავტორის ელ-ფოსტის მითითება)",
          en: "Email (the author's and co-author's addresses are required)",
        },
        kind: "text",
        required: req,
      },
      { name: "mobile", label: { ka: "მობილური", en: "Mobile" }, kind: "tel", required: req },
      {
        name: "abstract",
        label: { ka: "აბსტრაქტის ატვირთვა (მითითებულ ფორმატში - MS Word)", en: "Upload Abstract (docx. doc. or pdf )" },
        kind: "file",
        accept: ABSTRACT,
        required: req,
      },
    ],
    submit,
    thanks,
  },
  {
    // Fluent Forms #12, "Contact Form Halc Conference"
    id: "conf-halc",
    title: { ka: "რეგისტრაცია — HALC-ის კონფერენცია", en: "Registration — HALC Conference" },
    intro: { ka: "", en: "" },
    fields: [
      { name: "firstName", label: en("First Name"), kind: "text", required: req },
      { name: "lastName", label: en("Last Name"), kind: "text", required: req },
      { name: "email", label: en("Email"), kind: "email", required: req },
      { name: "subject", label: en("Subject"), kind: "text" },
      { name: "message", label: en("Message"), kind: "textarea", required: req },
    ],
    submit,
    thanks,
  },
  {
    // CF7 #62652 on /interc/submission/
    id: "conf-young-researchers",
    title: { ka: "რეგისტრაცია — INTERC", en: "Registration — INTERC" },
    intro: { ka: "", en: "" },
    fields: [
      { name: "name", label: en("Name and Surname"), kind: "text", required: req },
      { name: "email", label: en("Email"), kind: "email", required: req },
      {
        name: "field",
        label: en("Choose your field that best approximates the subject matter of your submission"),
        kind: "select",
        required: req,
        options: [
          { value: "social", label: en("Social Sciences and Humanities") },
          { value: "business", label: en("Business and Economics") },
          { value: "science", label: en("Science, Technology, and Engineering") },
          {
            value: "education",
            label: en("Education (Teaching language, pedagogy, education management, higher education, etc.)"),
          },
        ],
      },
      {
        name: "language",
        label: en("Language of presentation"),
        kind: "select",
        required: req,
        options: [
          { value: "en", label: en("English") },
          { value: "ka", label: en("Georgian") },
        ],
      },
      {
        name: "affiliation",
        label: en("Institutional Affiliation (What is the name of the institution, School, University you're CURRENTLY associated with?)"),
        kind: "text",
        required: req,
      },
      { name: "country", label: en("Country"), kind: "text", required: req },
      { name: "abstract", label: en("Upload Abstract (docx. doc. or pdf )"), kind: "file", accept: ABSTRACT, required: req },
    ],
    submit,
    thanks,
  },
  {
    // ARForms "Silkroad Conference Registration", silkroad.ibsu.edu.ge/registration/
    id: "conf-silk-road",
    title: { ka: "Silkroad Conference Registration", en: "Silkroad Conference Registration" },
    intro: {
      ka: "ასევე შეგიძლიათ გამოაგზავნოთ აბსტრაქტები ელ-ფოსტაზე: silkroad@ibsu.edu.ge",
      en: "You can also send your abstracts directly to the e-mail address: silkroad@ibsu.edu.ge",
    },
    fields: [
      { name: "name", label: en("Name"), kind: "text", required: req },
      { name: "surname", label: en("Surname"), kind: "text", required: req },
      { name: "email", label: en("Email"), kind: "email", required: req },
      {
        name: "coAuthors",
        label: en("Co-Author(s) Name (List the names of ALL co-author(s) name, Separate each person with a comma (,)."),
        kind: "textarea",
      },
      { name: "coAuthorEmail", label: en("Alternative (Co-Author's) email"), kind: "text" },
      { name: "coAuthorsAttending", label: en("Will the co-author(s) be attending the conference?"), kind: "radio", options: YES_NO },
      { name: "title", label: en("Title of Paper"), kind: "text" },
      {
        name: "affiliation",
        label: en("Institutional Affiliation (What is the name of the institution, School, University you're CURRENTLY associated with?"),
        kind: "textarea",
        required: req,
      },
      { name: "field", label: en("Choose your field that best approximates the subject matter of your submission"), kind: "text" },
      { name: "country", label: en("Country"), kind: "text" },
      { name: "abstract", label: en("Upload Abstract File (Should be in following formats (docx. doc. or pdf )"), kind: "file", accept: ABSTRACT, required: req },
      { name: "paper", label: en("Upload Full Paper (Should be in following formats (docx. doc. or pdf )"), kind: "file", accept: ABSTRACT, required: req },
    ],
    submit,
    thanks,
  },
  {
    // the "create an account" form behind ircelt.ibsu.edu.ge's Abstract
    // Submission (WP Abstracts), with the abstract it was for
    id: "conf-irceelt",
    title: en("IRCEELT-2026 Registration & Abstract Submission"),
    intro: { ka: "", en: "" },
    fields: [
      {
        name: "salutation",
        label: en("Title"),
        kind: "select",
        required: req,
        options: ["Mr", "Mrs", "Dr", "Prof"].map((t) => ({ value: t, label: en(t) })),
      },
      { name: "firstName", label: en("First Name"), kind: "text", required: req },
      { name: "lastName", label: en("Last Name"), kind: "text", required: req },
      { name: "email", label: en("Email"), kind: "email", required: req },
      { name: "organization", label: en("Organization (Institutional Affiliation)"), kind: "text", required: req },
      {
        name: "participation",
        label: en("Type of Participation"),
        kind: "select",
        required: req,
        options: [
          { value: "in-person", label: en("In person") },
          { value: "virtual", label: en("Virtual") },
        ],
      },
      {
        name: "day",
        label: en("When do want to present your paper"),
        kind: "select",
        required: req,
        options: [
          { value: "day1-in-person", label: en("Day 1 (In Person)") },
          { value: "day2-in-person", label: en("Day 2 (In Person)") },
          { value: "day2-virtual", label: en("Day 2 (Virtual)") },
        ],
      },
      { name: "abstract", label: en("Abstract"), kind: "file", accept: ABSTRACT, required: req },
    ],
    submit,
    thanks,
  },
];

FORMS.push(...CONFERENCE_FORMS);

export const FORM_IDS = FORMS.map((f) => f.id);
