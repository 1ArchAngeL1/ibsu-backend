/**
 * The home page's own content: the bands the site draws on `/`, each as
 * records an editor changes in the admin rather than constants in the
 * website's components.
 *
 * Declared by hand, like everything in `catalogue.ts`'s extra collections:
 * none of this came out of the migration, so the inference never saw it.
 * Each collection is `hidden` because it has a screen of its own in the
 * admin (Stories); the generic Collections list would only be a second,
 * worse way in.
 */
import type { CollectionDef, FieldDef } from "./types";

/** Where a picture is anchored when the frame crops it — CSS `object-position`. */
export const FOCUS_OPTIONS = [
  { value: "center", label: "Middle" },
  { value: "top", label: "Top" },
  { value: "bottom", label: "Bottom" },
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
];

/** `Section`'s tones, as the page builder offers them. */
export const TONE_OPTIONS = [
  { value: "blue", label: "Navy band" },
  { value: "paper", label: "Paper — the marble shows through" },
  { value: "gray", label: "Grey band" },
  { value: "yellow", label: "Yellow tint" },
  { value: "pink", label: "Pink tint" },
];

const LINK_HELP = "A page on this site (/student/life) or a full address (https://…).";

/**
 * The story cards and the full-screen viewer they open (22.12, client:
 * "images and everything about the stories managed from the admin, in a
 * separate tab").
 *
 * Until now the four stories were a constant in the website's
 * `StudentStories` — four photographs, one shared link — with their
 * captions in Page copy, so an editor could reword a story but not add one,
 * swap its picture or point it anywhere. One record is one story now: a
 * picture for the card, a video if it has one, the caption, where its
 * button leads. The order here is the order on the page.
 */
const HOME_STORIES: CollectionDef = {
  name: "homeStories",
  label: "Stories",
  group: "Home page",
  kind: "list",
  hidden: true,
  description:
    "The story cards on the home page, in this order, and what each opens: a picture or a video, its caption and its button. Only published stories show.",
  titleField: "title",
  sortable: true,
  tags: [],
  routes: ["/"],
  fields: [
    {
      name: "title",
      label: "Caption",
      kind: "text",
      localized: true,
      required: true,
      listColumn: true,
      help: "The line at the foot of the card, and of the story when it is open.",
    },
    {
      name: "image",
      label: "Picture",
      kind: "image",
      required: true,
      listColumn: true,
      help: "Upright pictures fit best (9:16, a phone held upright). It is the card, and the story itself when there is no video.",
    },
    {
      name: "position",
      label: "Picture focus",
      kind: "select",
      options: FOCUS_OPTIONS,
      help: "Which part of the picture stays in view when it is cropped to the tall frame.",
    },
    {
      name: "video",
      label: "Video",
      kind: "video",
      nullable: true,
      listColumn: true,
      help: "Optional. An upright MP4 or WebM, up to 25 MB. It plays when the story is opened, with the picture as its cover; the story moves on when it ends.",
    },
    {
      name: "seconds",
      label: "Seconds on screen",
      kind: "number",
      nullable: true,
      help: "How long a picture story stays up before the next one. Leave empty to use the section's setting. A video always plays to its end.",
    },
    {
      name: "href",
      label: "Button link",
      kind: "text",
      nullable: true,
      help: `Where the button under the caption leads. ${LINK_HELP} Leave empty to use the section's link.`,
    },
    {
      name: "linkLabel",
      label: "Button text",
      kind: "text",
      localized: true,
      nullable: true,
      help: "Leave empty to use the section's button text.",
    },
  ],
};

/** Words only a screen reader says; grouped so they stay out of the way. */
const VIEWER_LABELS: FieldDef = {
  name: "labels",
  label: "Screen-reader labels",
  kind: "object",
  help: "Never shown on screen: what a screen reader announces for the viewer and its buttons.",
  fields: [
    { name: "label", label: "The open story", kind: "text", localized: true },
    {
      name: "open",
      label: "A card",
      kind: "text",
      localized: true,
      help: "{title} is replaced with the story's caption.",
    },
    { name: "close", label: "Close button", kind: "text", localized: true },
    { name: "prev", label: "Previous story", kind: "text", localized: true },
    { name: "next", label: "Next story", kind: "text", localized: true },
    { name: "mute", label: "Sound off", kind: "text", localized: true },
    { name: "unmute", label: "Sound on", kind: "text", localized: true },
  ],
};

/**
 * Everything about the stories band that is not one story: its heading,
 * whom the stories are credited to, the button every story falls back to,
 * the clock and the look. These were Page copy (`stories.*`) and constants
 * in the component.
 */
const HOME_STORIES_SECTION: CollectionDef = {
  name: "homeStoriesSection",
  label: "Stories section",
  group: "Home page",
  kind: "singleton",
  hidden: true,
  description:
    "The stories band as a whole: its heading, the name and picture the stories are credited to, the button every story falls back to, how long a picture stays up, and how the band looks.",
  titleField: "heading",
  tags: [],
  routes: ["/"],
  fields: [
    { name: "heading", label: "Heading", kind: "text", localized: true, required: true },
    {
      name: "author",
      label: "Credited to",
      kind: "text",
      localized: true,
      help: "The name beside the round picture at the top of every story, as on Instagram.",
    },
    {
      name: "avatar",
      label: "Round picture",
      kind: "image",
      help: "Shown in a small white circle beside that name. A logo with space around it works best.",
    },
    {
      name: "href",
      label: "Button link",
      kind: "text",
      help: `Where a story's button leads when the story has no link of its own. ${LINK_HELP}`,
    },
    {
      name: "readMore",
      label: "Button text",
      kind: "text",
      localized: true,
      help: "Used by every story without button text of its own.",
    },
    {
      name: "seconds",
      label: "Seconds per picture",
      kind: "number",
      help: "How long a picture story stays up before the viewer moves on. 6 is Instagram's pace.",
    },
    {
      name: "tone",
      label: "Background",
      kind: "select",
      options: TONE_OPTIONS,
    },
    {
      name: "columns",
      label: "Cards per row",
      kind: "select",
      help: "On a wide screen. Phones always show two.",
      // first is what a new record starts with: the design's four
      options: [
        { value: "4", label: "Four" },
        { value: "3", label: "Three" },
        { value: "5", label: "Five" },
      ],
    },
    VIEWER_LABELS,
  ],
};

export const HOME_PAGE_COLLECTIONS: CollectionDef[] = [HOME_STORIES, HOME_STORIES_SECTION];
