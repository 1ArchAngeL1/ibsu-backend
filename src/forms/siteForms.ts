/**
 * The site's own forms that were drawn by hand in the website — the contact
 * form, the applicant registrations, the conference abstract — as admin
 * forms (21.12, client: "all the forms on our website managed from the admin
 * panel, inputs added and styled as in WordPress").
 *
 * GENERATED once from the site's copy (seed/copy/messages.*.json), so the
 * words are the ones the pages showed. These are seeds: each is written to
 * the `forms` collection the first time the API starts without it, and from
 * then on the admin's copy is the form. Editing this file changes nothing
 * on a database that already has the form.
 */
import type { SeedForm } from "./seeds";

export const SITE_FORMS: SeedForm[] = [
  {
    "id": "contact",
    "pages": [
      "/contact"
    ],
    "title": {
      "ka": "მოგვწერეთ — საკონტაქტო ფორმა",
      "en": "Write to us — contact form"
    },
    "fields": [
      {
        "name": "first",
        "kind": "text",
        "label": {
          "ka": "სახელი",
          "en": "First name"
        },
        "placeholder": {
          "ka": "სახელი",
          "en": "First name"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "last",
        "kind": "text",
        "label": {
          "ka": "გვარი",
          "en": "Last name"
        },
        "placeholder": {
          "ka": "გვარი",
          "en": "Last name"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "email",
        "kind": "email",
        "label": {
          "ka": "ელ-ფოსტა",
          "en": "Email"
        },
        "placeholder": {
          "ka": "ელ-ფოსტა",
          "en": "Email"
        },
        "required": true
      },
      {
        "name": "subject",
        "kind": "text",
        "label": {
          "ka": "თემა",
          "en": "Subject"
        },
        "placeholder": {
          "ka": "თემა",
          "en": "Subject"
        }
      },
      {
        "name": "message",
        "kind": "textarea",
        "label": {
          "ka": "შეტყობინება",
          "en": "Message"
        },
        "placeholder": {
          "ka": "შეტყობინება",
          "en": "Message"
        },
        "required": true
      }
    ],
    "submit": {
      "ka": "გაგზავნა",
      "en": "Send"
    },
    "thanks": {
      "ka": "<p>გმადლობთ — თქვენი შეტყობინება მიღებულია. ვუპასუხებთ მითითებულ ელფოსტაზე.</p>",
      "en": "<p>Thank you — your message has been received. We will reply to the email you provided.</p>"
    },
    "style": {
      "labels": "bold",
      "fields": "outline",
      "accent": "navy",
      "requiredNote": false,
      "button": {
        "color": "yellow",
        "width": "auto",
        "align": "left",
        "shape": "pill",
        "arrow": true
      }
    }
  },
  {
    "id": "group-visit",
    "pages": [
      "/applicants/group-visits"
    ],
    "title": {
      "ka": "ჯგუფური ვიზიტის მოთხოვნა",
      "en": "Group visit request"
    },
    "fields": [
      {
        "name": "school",
        "kind": "text",
        "label": {
          "ka": "სკოლა",
          "en": "School"
        },
        "placeholder": {
          "ka": "თქვენი სკოლის სახელი",
          "en": "Your school's name"
        },
        "required": true
      },
      {
        "name": "name",
        "kind": "text",
        "label": {
          "ka": "საკონტაქტო პირი",
          "en": "Contact name"
        },
        "placeholder": {
          "ka": "მასწავლებელი / ორგანიზატორი",
          "en": "Teacher / organiser"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "size",
        "kind": "text",
        "label": {
          "ka": "ჯგუფის ზომა",
          "en": "Group size"
        },
        "placeholder": {
          "ka": "მაგ. 25 მოსწავლე",
          "en": "e.g. 25 students"
        },
        "width": "half"
      },
      {
        "name": "email",
        "kind": "email",
        "label": {
          "ka": "ელფოსტა",
          "en": "Email"
        },
        "placeholder": {
          "ka": "you@school.ge",
          "en": "you@school.ge"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "dates",
        "kind": "text",
        "label": {
          "ka": "სასურველი თარიღები",
          "en": "Preferred dates"
        },
        "placeholder": {
          "ka": "მაგ. მარტის ბოლო",
          "en": "e.g. late March"
        },
        "width": "half"
      },
      {
        "name": "focus",
        "kind": "select",
        "label": {
          "ka": "საინტერესო საგნები",
          "en": "Subjects of interest"
        },
        "default": "mix",
        "options": [
          {
            "value": "mix",
            "label": {
              "ka": "ნაზავი — გაგვაკვირვეთ",
              "en": "A mix — surprise us"
            }
          },
          {
            "value": "business",
            "label": {
              "ka": "ბიზნესი და ეკონომიკა",
              "en": "Business & economics"
            }
          },
          {
            "value": "computing",
            "label": {
              "ka": "კომპიუტერული მეცნიერება და არქიტექტურა",
              "en": "Computer science & architecture"
            }
          },
          {
            "value": "law",
            "label": {
              "ka": "სამართალი და მმართველობა",
              "en": "Law & governance"
            }
          },
          {
            "value": "humanities",
            "label": {
              "ka": "ჰუმანიტარია და სოციალური მეცნიერებები",
              "en": "Humanities & social sciences"
            }
          },
          {
            "value": "medicine",
            "label": {
              "ka": "მედიცინა",
              "en": "Medicine"
            }
          }
        ]
      },
      {
        "name": "dataConsent",
        "kind": "consent",
        "label": {
          "ka": "",
          "en": ""
        },
        "text": {
          "ka": "თანახმა ვარ, ჩემი პერსონალური ინფორმაცია შავი ზღვის საერთაშორისო უნივერსიტეტმა გამოიყენოს ჩემთან საკონტაქტოდ, იმ პირობით, რომ არ გადასცემს მესამე მხარეს.",
          "en": "I agree that the International Black Sea University may use my personal information to contact me, on condition that it is not passed to third parties."
        },
        "required": true
      },
      {
        "name": "mediaConsent",
        "kind": "consent",
        "label": {
          "ka": "",
          "en": ""
        },
        "text": {
          "ka": "თანახმა ვარ, ტრენინგზე გადაღებული ფოტო/ვიდეო მასალა უნივერსიტეტმა განათავსოს ინტერნეტ საკომუნიკაციო არხებზე.",
          "en": "I agree that photo/video material taken at the event may be published by the university on its online communication channels."
        }
      }
    ],
    "submit": {
      "ka": "გამოგზავნე მოთხოვნა",
      "en": "Send the request"
    },
    "thanks": {
      "ka": "<p><strong>მოთხოვნა გაიგზავნა</strong></p><p>მადლობა — მიღების სამსახური შემოგთავაზებთ ვიზიტის დღეს.</p>",
      "en": "<p><strong>Request sent</strong></p><p>Thanks — admissions will come back to you with a proposed day.</p>"
    },
    "style": {
      "labels": "caps",
      "fields": "filled",
      "accent": "blue",
      "button": {
        "color": "yellow",
        "width": "full",
        "align": "left",
        "shape": "pill",
        "arrow": true
      },
      "requiredNote": false
    }
  },
  {
    "id": "open-day",
    "pages": [
      "/applicants/open-day"
    ],
    "title": {
      "ka": "ღია კარის დღე — რეგისტრაცია",
      "en": "Open Day — registration"
    },
    "intro": {
      "ka": "მოგვწერე, ვინ ესწრება, და დაგიკავშირდებით თარიღის, კამპუსის მისამართისა და დღის განრიგის დასაზუსტებლად.",
      "en": "Tell us who's coming and we'll be in touch with the date, the campus address and the day's schedule."
    },
    "fields": [
      {
        "name": "name",
        "kind": "text",
        "label": {
          "ka": "სახელი და გვარი",
          "en": "First & last name"
        },
        "required": true
      },
      {
        "name": "personalId",
        "kind": "number",
        "label": {
          "ka": "პირადი ნომერი",
          "en": "Personal ID number"
        },
        "required": true,
        "digits": 11,
        "placeholder": {
          "ka": "11 ციფრი",
          "en": "11 digits"
        },
        "width": "twoThirds"
      },
      {
        "name": "grade",
        "kind": "select",
        "label": {
          "ka": "კლასი",
          "en": "Grade"
        },
        "default": "12",
        "options": [
          {
            "value": "9",
            "label": {
              "ka": "9",
              "en": "9"
            }
          },
          {
            "value": "10",
            "label": {
              "ka": "10",
              "en": "10"
            }
          },
          {
            "value": "11",
            "label": {
              "ka": "11",
              "en": "11"
            }
          },
          {
            "value": "12",
            "label": {
              "ka": "12",
              "en": "12"
            }
          },
          {
            "value": "other",
            "label": {
              "ka": "სხვა",
              "en": "Other"
            }
          }
        ],
        "width": "third"
      },
      {
        "name": "phone",
        "kind": "tel",
        "label": {
          "ka": "მობილურის ნომერი",
          "en": "Mobile number"
        },
        "placeholder": {
          "ka": "+995 ...",
          "en": "+995 ..."
        },
        "required": true
      },
      {
        "name": "contactConsent",
        "kind": "consent",
        "label": {
          "ka": "",
          "en": ""
        },
        "text": {
          "ka": "თანახმა ვარ, ჩემი პერსონალური ინფორმაცია უნივერსიტეტმა გამოიყენოს ჩემთან საკონტაქტოდ, იმ პირობით, რომ არ გადასცემს მესამე მხარეს.",
          "en": "I agree that the university may use my personal information to contact me, on condition that it is not passed to third parties."
        },
        "required": true
      },
      {
        "name": "mediaConsent",
        "kind": "consent",
        "label": {
          "ka": "",
          "en": ""
        },
        "text": {
          "ka": "თანახმა ვარ, ტრენინგზე გადაღებული ფოტო/ვიდეო მასალა უნივერსიტეტმა განათავსოს ინტერნეტ საკომუნიკაციო არხებზე.",
          "en": "I agree that photo/video material taken at the event may be published by the university on its online communication channels."
        }
      }
    ],
    "submit": {
      "ka": "დადასტურება",
      "en": "Confirm"
    },
    "thanks": {
      "ka": "<p><strong>რეგისტრაცია მიღებულია</strong></p><p>მადლობა — შენი მონაცემები შევინახეთ და მიღების სამსახური მალე დაგიკავშირდება.</p>",
      "en": "<p><strong>We've got it</strong></p><p>Thanks — we've saved your details and the admissions team will be in touch shortly.</p>"
    },
    "style": {
      "labels": "caps",
      "fields": "filled",
      "accent": "blue",
      "button": {
        "color": "yellow",
        "width": "full",
        "align": "left",
        "shape": "pill",
        "arrow": true
      },
      "requiredNote": false
    }
  },
  {
    "id": "masterclass",
    "pages": [
      "/applicants/meet-the-lecturers"
    ],
    "title": {
      "ka": "მასტერკლასზე რეგისტრაცია",
      "en": "Masterclass sign-up"
    },
    "intro": {
      "ka": "გვითხარი, რომელ მასტერკლასს დაესწრებოდი, ან რომელი საგნის გაცნობა გსურს, და ადგილს შეგინახავთ.",
      "en": "Tell us which masterclass you'd like to attend, or the subject you want to explore, and we'll save you a seat."
    },
    "fields": [
      {
        "name": "programme",
        "kind": "select",
        "label": {
          "ka": "მასტერკლასი",
          "en": "Masterclass"
        },
        "optionsFrom": "page",
        "options": [],
        "required": true
      },
      {
        "name": "name",
        "kind": "text",
        "label": {
          "ka": "სახელი და გვარი",
          "en": "First & last name"
        },
        "required": true
      },
      {
        "name": "personalId",
        "kind": "number",
        "label": {
          "ka": "პირადი ნომერი",
          "en": "Personal ID number"
        },
        "required": true,
        "digits": 11,
        "placeholder": {
          "ka": "11 ციფრი",
          "en": "11 digits"
        },
        "width": "twoThirds"
      },
      {
        "name": "grade",
        "kind": "select",
        "label": {
          "ka": "კლასი",
          "en": "Grade"
        },
        "default": "12",
        "options": [
          {
            "value": "9",
            "label": {
              "ka": "9",
              "en": "9"
            }
          },
          {
            "value": "10",
            "label": {
              "ka": "10",
              "en": "10"
            }
          },
          {
            "value": "11",
            "label": {
              "ka": "11",
              "en": "11"
            }
          },
          {
            "value": "12",
            "label": {
              "ka": "12",
              "en": "12"
            }
          },
          {
            "value": "other",
            "label": {
              "ka": "სხვა",
              "en": "Other"
            }
          }
        ],
        "width": "third"
      },
      {
        "name": "phone",
        "kind": "tel",
        "label": {
          "ka": "მობილურის ნომერი",
          "en": "Mobile number"
        },
        "placeholder": {
          "ka": "+995 ...",
          "en": "+995 ..."
        },
        "required": true
      },
      {
        "name": "message",
        "kind": "textarea",
        "label": {
          "ka": "საგანი, რომლის გაცნობაც გსურს (არასავალდებულო)",
          "en": "The subject you want to explore (optional)"
        }
      },
      {
        "name": "contactConsent",
        "kind": "consent",
        "label": {
          "ka": "",
          "en": ""
        },
        "text": {
          "ka": "თანახმა ვარ, ჩემი პერსონალური ინფორმაცია უნივერსიტეტმა გამოიყენოს ჩემთან საკონტაქტოდ, იმ პირობით, რომ არ გადასცემს მესამე მხარეს.",
          "en": "I agree that the university may use my personal information to contact me, on condition that it is not passed to third parties."
        },
        "required": true
      },
      {
        "name": "mediaConsent",
        "kind": "consent",
        "label": {
          "ka": "",
          "en": ""
        },
        "text": {
          "ka": "თანახმა ვარ, ტრენინგზე გადაღებული ფოტო/ვიდეო მასალა უნივერსიტეტმა განათავსოს ინტერნეტ საკომუნიკაციო არხებზე.",
          "en": "I agree that photo/video material taken at the event may be published by the university on its online communication channels."
        }
      }
    ],
    "submit": {
      "ka": "დადასტურება",
      "en": "Confirm"
    },
    "thanks": {
      "ka": "<p><strong>რეგისტრაცია მიღებულია</strong></p><p>მადლობა — მიღების სამსახური დაგიკავშირდება ადგილის დასადასტურებლად.</p>",
      "en": "<p><strong>We've got it</strong></p><p>Thanks — admissions will be in touch to confirm your seat.</p>"
    },
    "style": {
      "labels": "caps",
      "fields": "filled",
      "accent": "blue",
      "button": {
        "color": "yellow",
        "width": "full",
        "align": "left",
        "shape": "pill",
        "arrow": true
      },
      "requiredNote": false
    }
  },
  {
    "id": "seasonal-school",
    "pages": [
      "/applicants/seasonal-schools"
    ],
    "title": {
      "ka": "სეზონური სკოლა — რეგისტრაცია",
      "en": "Seasonal school — registration"
    },
    "fields": [
      {
        "name": "training",
        "kind": "hidden",
        "label": {
          "ka": "ტრენინგი",
          "en": "Training"
        },
        "default": ""
      },
      {
        "name": "name",
        "kind": "text",
        "label": {
          "ka": "სახელი, გვარი",
          "en": "Full name"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "email",
        "kind": "email",
        "label": {
          "ka": "ელ-ფოსტა",
          "en": "E-mail"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "personalId",
        "kind": "number",
        "label": {
          "ka": "პირადი ნომერი",
          "en": "Personal ID number"
        },
        "required": true,
        "digits": 11,
        "width": "half"
      },
      {
        "name": "phone",
        "kind": "tel",
        "label": {
          "ka": "მობილურის ნომერი",
          "en": "Mobile number"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "school",
        "kind": "text",
        "label": {
          "ka": "სკოლა",
          "en": "School"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "grade",
        "kind": "select",
        "label": {
          "ka": "კლასი",
          "en": "Grade"
        },
        "options": [
          {
            "value": "9",
            "label": {
              "ka": "9",
              "en": "9"
            }
          },
          {
            "value": "10",
            "label": {
              "ka": "10",
              "en": "10"
            }
          },
          {
            "value": "11",
            "label": {
              "ka": "11",
              "en": "11"
            }
          },
          {
            "value": "12",
            "label": {
              "ka": "12",
              "en": "12"
            }
          }
        ],
        "width": "half"
      },
      {
        "name": "heard",
        "kind": "radio",
        "display": "pills",
        "label": {
          "ka": "საიდან გაიგეთ ჩვენს შესახებ?",
          "en": "How did you hear about us?"
        },
        "required": true,
        "options": [
          {
            "value": "Facebook",
            "label": {
              "ka": "Facebook",
              "en": "Facebook"
            }
          },
          {
            "value": "Instagram",
            "label": {
              "ka": "Instagram",
              "en": "Instagram"
            }
          },
          {
            "value": "Tiktok",
            "label": {
              "ka": "Tiktok",
              "en": "Tiktok"
            }
          },
          {
            "value": "other",
            "label": {
              "ka": "სხვა",
              "en": "Other"
            }
          }
        ]
      },
      {
        "name": "consentContact",
        "kind": "consent",
        "label": {
          "ka": "",
          "en": ""
        },
        "text": {
          "ka": "თანახმა ვარ, ჩემი პერსონალური ინფორმაცია შავი ზღვის საერთაშორისო უნივერსიტეტმა გამოიყენოს ჩემთან საკონტაქტოდ, იმ პირობით, რომ არ გადასცემს მესამე მხარეს.",
          "en": "I agree that International Black Sea University may use my personal information to contact me, on condition that it is not passed to third parties."
        },
        "required": true
      },
      {
        "name": "consentMedia",
        "kind": "consent",
        "label": {
          "ka": "",
          "en": ""
        },
        "text": {
          "ka": "თანახმა ვარ, ტრენინგზე გადაღებული ფოტო/ვიდეო მასალა უნივერსიტეტმა განათავსოს ინტერნეტ საკომუნიკაციო არხებზე.",
          "en": "I agree that photo/video material taken at the training may be published by the university on its online communication channels."
        },
        "required": true
      }
    ],
    "submit": {
      "ka": "გაგზავნა",
      "en": "Send"
    },
    "thanks": {
      "ka": "<p><strong>რეგისტრაცია მიღებულია</strong></p><p>მადლობა — შენი მონაცემები შევინახეთ და მიღების სამსახური მალე დაგიკავშირდება.</p>",
      "en": "<p><strong>We've got it</strong></p><p>Thanks — we've saved your details and the admissions team will be in touch shortly.</p>"
    },
    "style": {
      "labels": "caps",
      "fields": "outline",
      "accent": "navy",
      "button": {
        "color": "yellow",
        "width": "auto",
        "align": "left",
        "shape": "pill",
        "arrow": true
      },
      "requiredNote": false
    }
  },
  {
    "id": "career-guide",
    "pages": [
      "/applicants/career-guide"
    ],
    "title": {
      "ka": "კარიერული გზამკვლევი — რეგისტრაცია",
      "en": "Career guide — registration"
    },
    "fields": [
      {
        "name": "name",
        "kind": "text",
        "label": {
          "ka": "სახელი, გვარი",
          "en": "Full name"
        },
        "required": true
      },
      {
        "name": "email",
        "kind": "email",
        "label": {
          "ka": "ელ-ფოსტა",
          "en": "E-mail"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "phone",
        "kind": "tel",
        "label": {
          "ka": "მობილურის ნომერი",
          "en": "Mobile number"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "grade",
        "kind": "select",
        "label": {
          "ka": "კლასი",
          "en": "Grade"
        },
        "required": true,
        "options": [
          {
            "value": "9",
            "label": {
              "ka": "9",
              "en": "9"
            }
          },
          {
            "value": "10",
            "label": {
              "ka": "10",
              "en": "10"
            }
          },
          {
            "value": "11",
            "label": {
              "ka": "11",
              "en": "11"
            }
          },
          {
            "value": "12",
            "label": {
              "ka": "12",
              "en": "12"
            }
          }
        ]
      },
      {
        "name": "consentContact",
        "kind": "consent",
        "label": {
          "ka": "",
          "en": ""
        },
        "text": {
          "ka": "თანახმა ვარ, ჩემი პერსონალური ინფორმაცია შავი ზღვის საერთაშორისო უნივერსიტეტმა გამოიყენოს ჩემთან საკონტაქტოდ, იმ პირობით, რომ არ გადასცემს მესამე მხარეს.",
          "en": "I agree that International Black Sea University may use my personal information to contact me, on condition that it is not passed to third parties."
        },
        "required": true
      },
      {
        "name": "consentMedia",
        "kind": "consent",
        "label": {
          "ka": "",
          "en": ""
        },
        "text": {
          "ka": "თანახმა ვარ, ტრენინგზე გადაღებული ფოტო/ვიდეო მასალა უნივერსიტეტმა განათავსოს ინტერნეტ საკომუნიკაციო არხებზე.",
          "en": "I agree that photo/video material taken at the training may be published by the university on its online communication channels."
        },
        "required": true
      }
    ],
    "submit": {
      "ka": "გაგზავნა",
      "en": "Send"
    },
    "thanks": {
      "ka": "<p><strong>რეგისტრაცია მიღებულია</strong></p><p>მადლობა — შენი მონაცემები შევინახეთ და მიღების სამსახური მალე დაგიკავშირდება.</p>",
      "en": "<p><strong>We've got it</strong></p><p>Thanks — we've saved your details and the admissions team will be in touch shortly.</p>"
    },
    "footnote": {
      "ka": "*ლინკზე განმეორებით შესვლის სურვილის შემთხვევაში შეგიძლიათ რეგისტრაციის გარეშე ისარგებლოთ მეილზე გამოგზავნილი ბმულით.",
      "en": "*If you want to open the link again, you can use the link sent to your e-mail without registering."
    },
    "style": {
      "labels": "caps",
      "fields": "outline",
      "accent": "navy",
      "button": {
        "color": "yellow",
        "width": "full",
        "align": "left",
        "shape": "pill",
        "arrow": true
      },
      "requiredNote": false
    }
  },
  {
    "id": "choose-profession",
    "pages": [
      "/applicants/choose-profession"
    ],
    "title": {
      "ka": "აირჩიე პროფესია — ტესტის ბმული",
      "en": "Choose a profession — test link"
    },
    "fields": [
      {
        "name": "name",
        "kind": "text",
        "label": {
          "ka": "სახელი და გვარი",
          "en": "First & last name"
        },
        "required": true,
        "width": "twoThirds"
      },
      {
        "name": "grade",
        "kind": "number",
        "label": {
          "ka": "კლასი",
          "en": "Grade"
        },
        "width": "third"
      },
      {
        "name": "personalId",
        "kind": "number",
        "label": {
          "ka": "პირადი ნომერი",
          "en": "Personal ID number"
        },
        "required": true,
        "digits": 11
      },
      {
        "name": "phone",
        "kind": "tel",
        "label": {
          "ka": "მობილურის ნომერი",
          "en": "Mobile number"
        }
      },
      {
        "name": "dataConsent",
        "kind": "consent",
        "label": {
          "ka": "",
          "en": ""
        },
        "text": {
          "ka": "თანახმა ვარ, ჩემი პერსონალური ინფორმაცია შავი ზღვის საერთაშორისო უნივერსიტეტმა გამოიყენოს ჩემთან საკონტაქტოდ, იმ პირობით, რომ არ გადასცემს მესამე მხარეს.",
          "en": "I agree that the International Black Sea University may use my personal information to contact me, on condition that it is not passed to third parties."
        },
        "required": true
      },
      {
        "name": "mediaConsent",
        "kind": "consent",
        "label": {
          "ka": "",
          "en": ""
        },
        "text": {
          "ka": "თანახმა ვარ, ტრენინგზე გადაღებული ფოტო/ვიდეო მასალა უნივერსიტეტმა განათავსოს ინტერნეტ საკომუნიკაციო არხებზე.",
          "en": "I agree that photo/video material taken at the event may be published by the university on its online communication channels."
        }
      }
    ],
    "submit": {
      "ka": "გაიარე პროფესიის ტესტი",
      "en": "Take the profession test"
    },
    "thanks": {
      "ka": "",
      "en": ""
    },
    "confirmation": {
      "type": "page",
      "url": "/applicants/quiz",
      "after": "hide"
    },
    "footnote": {
      "ka": "შენი მონაცემები გამოიყენება მხოლოდ შენთან დასაკავშირებლად და არ გადაეცემა მესამე მხარეს.",
      "en": "Your details are used only to contact you and are not shared with third parties."
    },
    "style": {
      "labels": "caps",
      "fields": "outline",
      "accent": "navy",
      "button": {
        "color": "yellow",
        "width": "full",
        "align": "left",
        "shape": "pill",
        "arrow": true
      },
      "requiredNote": false
    }
  },
  {
    "id": "conference-abstract",
    "pages": [
      "/research/conferences"
    ],
    "title": {
      "ka": "კონფერენცია — აბსტრაქტის გაგზავნა",
      "en": "Conference — abstract submission"
    },
    "fields": [
      {
        "name": "conference",
        "kind": "hidden",
        "label": {
          "ka": "კონფერენცია",
          "en": "Conference"
        },
        "default": ""
      },
      {
        "name": "name",
        "kind": "text",
        "label": {
          "ka": "სახელი და გვარი",
          "en": "Name and surname"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "email",
        "kind": "email",
        "label": {
          "ka": "ელფოსტა",
          "en": "Email"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "field",
        "kind": "select",
        "label": {
          "ka": "მიმართულება",
          "en": "Field"
        },
        "placeholder": {
          "ka": "აირჩიე მიმართულება…",
          "en": "Choose your field…"
        },
        "required": true,
        "width": "half",
        "options": [
          {
            "value": "social-sciences-and-humanities",
            "label": {
              "ka": "სოციალური მეცნიერებები და ჰუმანიტარია",
              "en": "Social Sciences and Humanities"
            }
          },
          {
            "value": "business-and-economics",
            "label": {
              "ka": "ბიზნესი და ეკონომიკა",
              "en": "Business and Economics"
            }
          },
          {
            "value": "science-technology-and-engineering",
            "label": {
              "ka": "მეცნიერება, ტექნოლოგია და ინჟინერია",
              "en": "Science, Technology and Engineering"
            }
          },
          {
            "value": "education-teaching-pedagogy-management-higher-education-etc",
            "label": {
              "ka": "განათლება (სწავლება, პედაგოგიკა, მართვა, უმაღლესი განათლება და ა.შ.)",
              "en": "Education (teaching, pedagogy, management, higher education, etc.)"
            }
          }
        ]
      },
      {
        "name": "language",
        "kind": "select",
        "label": {
          "ka": "პრეზენტაციის ენა",
          "en": "Language of presentation"
        },
        "placeholder": {
          "ka": "აირჩიე ენა…",
          "en": "Choose a language…"
        },
        "required": true,
        "width": "half",
        "options": [
          {
            "value": "english",
            "label": {
              "ka": "ინგლისური",
              "en": "English"
            }
          },
          {
            "value": "georgian",
            "label": {
              "ka": "ქართული",
              "en": "Georgian"
            }
          }
        ]
      },
      {
        "name": "institution",
        "kind": "text",
        "label": {
          "ka": "დაწესებულება",
          "en": "Institutional affiliation"
        },
        "placeholder": {
          "ka": "შენი მიმდინარე სკოლა ან უნივერსიტეტი",
          "en": "Your current school or university"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "country",
        "kind": "text",
        "label": {
          "ka": "ქვეყანა",
          "en": "Country"
        },
        "required": true,
        "width": "half"
      },
      {
        "name": "abstract",
        "kind": "file",
        "label": {
          "ka": "ატვირთე აბსტრაქტი (.doc, .docx ან .pdf)",
          "en": "Upload abstract (.doc, .docx or .pdf)"
        },
        "accept": ".pdf,.doc,.docx",
        "required": true
      }
    ],
    "submit": {
      "ka": "წარადგინე აბსტრაქტი",
      "en": "Submit abstract"
    },
    "thanks": {
      "ka": "<p>გმადლობთ — შენი აბსტრაქტი მიღებულია. სამეცნიერო კომიტეტი დაგიკავშირდება ელფოსტით.</p>",
      "en": "<p>Thank you — your abstract has been received. The scientific committee will be in touch by email.</p>"
    },
    "style": {}
  }
];
