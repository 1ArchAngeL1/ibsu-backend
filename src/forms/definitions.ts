/**
 * The clubs office's application forms, ported from clubs.ibsu.edu.ge
 * (2.12, client): join a club, start a club, an activity application and a
 * goods request. The portal submitted them into its own back office; here
 * they are stored as submissions and read in the admin (Clubs → Applications).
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
 * The IBSU Academy's "send us a message" form joined them on 7.12 (client),
 * from ibsu.edu.ge/ibsu-academy/contact, with that form's five fields.
 *
 * Kept in code rather than in the admin: a form's fields are what its
 * submissions are read against, and an editor renaming one would orphan
 * every answer already given to it.
 */

export type L = { ka: string; en: string };

export interface Option {
  value: string;
  label: L;
}

export interface InputDef {
  name: string;
  label: L;
  kind: "text" | "email" | "tel" | "number" | "date" | "time" | "textarea" | "select" | "radio";
  required?: boolean;
  options?: Option[];
  /** options read at request time instead of written here */
  optionsFrom?: "clubs" | "schools";
  placeholder?: L;
  /** a short line under the label */
  help?: L;
}

/** Several inputs under one heading, answered as one object. */
export interface GroupDef {
  kind: "group";
  name: string;
  label: L;
  fields: InputDef[];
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
}

export type FieldDef = InputDef | GroupDef | RowsDef;

export interface FormDef {
  id: string;
  title: L;
  intro: L;
  fields: FieldDef[];
  submit: L;
  /** shown in place of the form once it is sent */
  thanks: L;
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
      {
        kind: "group",
        name: "advisor",
        label: { ka: "მრჩეველი", en: "Advisor" },
        fields: [{ name: "name", label: { ka: "სახელი გვარი", en: "Full name" }, kind: "text", required: req }],
      },
      { name: "chair", label: { ka: "სტუდენტური კლუბის თავმჯდომარე", en: "Chair of the student club" }, kind: "text", required: req },
      { name: "chairId", label: { ka: "სტუდენტური კლუბის თავმჯდომარის ID", en: "Chair's ID number" }, kind: "text", required: req },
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

FORMS.push({
  id: "academy",
  title: { ka: "გამოგვიგზავნეთ შეტყობინება", en: "Send us a message" },
  intro: {
    ka: "კითხვა ტრენინგის შესახებ? მოგვწერეთ და IBSU აკადემია დაგიკავშირდებათ.",
    en: "A question about a training? Write to us and IBSU Academy will get back to you.",
  },
  fields: [
    { name: "firstName", label: { ka: "სახელი", en: "First name" }, kind: "text", required: req },
    { name: "lastName", label: { ka: "გვარი", en: "Last name" }, kind: "text", required: req },
    { name: "email", label: { ka: "ელ-ფოსტა", en: "Email" }, kind: "email", required: req },
    { name: "subject", label: { ka: "თემა", en: "Subject" }, kind: "text", required: req },
    { name: "message", label: { ka: "შეტყობინება", en: "Message" }, kind: "textarea", required: req },
  ],
  submit: { ka: "გაგზავნა", en: "Send" },
  thanks: {
    ka: "შეტყობინება მიღებულია. IBSU აკადემია მალე დაგიკავშირდებათ.",
    en: "Your message has been received. IBSU Academy will be in touch soon.",
  },
});

export const FORM_IDS = FORMS.map((f) => f.id);
