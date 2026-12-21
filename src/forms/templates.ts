import { randomUUID } from "node:crypto";
import type { FormNotification, FormSettings } from "../schemas/form.schema";
import type { FieldDef, L } from "./definitions";

const both = (ka: string, en: string): L => ({ ka, en });

export const DEFAULT_SETTINGS: FormSettings = {
  confirmation: {
    type: "message",
    message: both(
      "გმადლობთ! თქვენი განაცხადი მიღებულია.",
      "Thank you! Your answer has been received.",
    ),
    url: "",
    after: "hide",
  },
  limit: { enabled: false, max: 100, message: both("", "") },
  schedule: { enabled: false, start: "", end: "", pending: both("", ""), expired: both("", "") },
};

/** What Fluent Forms put on every new form: an email to the office, off until it has an address. */
export function adminNotification(): FormNotification {
  return {
    id: randomUUID(),
    name: "Admin notification",
    enabled: false,
    to: { type: "email", email: "", field: "" },
    subject: "{form_title}: new entry #{submission.id}",
    body: "<p>A new entry has arrived.</p>{all_data}<p><a href=\"{submission.admin_url}\">Open it in the admin</a></p>",
    fromName: "",
    fromEmail: "",
    replyTo: "{inputs.email}",
    bcc: "",
  };
}

const NAME: FieldDef[] = [
  { name: "first_name", kind: "text", label: both("სახელი", "First name"), required: true, width: "half" },
  { name: "last_name", kind: "text", label: both("გვარი", "Last name"), required: true, width: "half" },
];
const EMAIL: FieldDef = { name: "email", kind: "email", label: both("ელ-ფოსტა", "Email"), required: true, width: "half" };
const PHONE: FieldDef = { name: "phone", kind: "tel", label: both("ტელეფონი", "Phone"), required: true, width: "half" };

/** "Add Form" offers these, as Fluent Forms offered its templates. */
export const TEMPLATES: { id: string; title: string; help: string; form: { title: L; fields: FieldDef[] } }[] = [
  {
    id: "blank",
    title: "Blank form",
    help: "Start from nothing and add the fields yourself.",
    form: { title: both("ახალი ფორმა", "New form"), fields: [] },
  },
  {
    id: "contact",
    title: "Contact form",
    help: "Name, email, subject and message.",
    form: {
      title: both("საკონტაქტო ფორმა", "Contact form"),
      fields: [
        ...NAME,
        EMAIL,
        { name: "subject", kind: "text", label: both("თემა", "Subject"), width: "half" },
        { name: "message", kind: "textarea", label: both("შეტყობინება", "Message"), required: true },
      ],
    },
  },
  {
    id: "registration",
    title: "Event registration",
    help: "Name, email, phone, school, and consent to be contacted.",
    form: {
      title: both("რეგისტრაცია", "Registration"),
      fields: [
        ...NAME,
        EMAIL,
        PHONE,
        {
          name: "status",
          kind: "radio",
          label: both("სტატუსი", "I am"),
          required: true,
          options: [
            { value: "pupil", label: both("მოსწავლე", "A pupil") },
            { value: "student", label: both("სტუდენტი", "A student") },
            { value: "graduate", label: both("კურსდამთავრებული", "A graduate") },
            { value: "other", label: both("სხვა", "Other") },
          ],
        },
        {
          name: "consent",
          kind: "consent",
          label: both("", ""),
          text: both(
            "ვეთანხმები, რომ უნივერსიტეტი დამიკავშირდება მითითებულ საკონტაქტო ინფორმაციაზე.",
            "I agree that the university may contact me at the details above.",
          ),
          required: true,
        },
      ],
    },
  },
  {
    id: "feedback",
    title: "Feedback survey",
    help: "A rating from 1 to 5 and a comment.",
    form: {
      title: both("უკუკავშირი", "Feedback"),
      fields: [
        {
          name: "rating",
          kind: "radio",
          label: both("როგორ შეაფასებდით?", "How would you rate it?"),
          required: true,
          options: ["1", "2", "3", "4", "5"].map((v) => ({ value: v, label: both(v, v) })),
        },
        { name: "comment", kind: "textarea", label: both("კომენტარი", "Comment") },
        { name: "email", kind: "email", label: both("ელ-ფოსტა (სურვილისამებრ)", "Email (optional)") },
      ],
    },
  },
];
