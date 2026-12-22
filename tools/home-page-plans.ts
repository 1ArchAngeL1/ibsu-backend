/**
 * How each home-page collection (src/content-model/home-page.ts) is built
 * from what the site showed before it existed: words from the page copy,
 * pictures and links from the constants that were in the website's
 * components.
 *
 * Read by tools/copy-to-records.ts, against the live copy of whichever
 * database it runs on — so an editor's rewording on the tester survives the
 * move — or against the seed's copy files to write seed/records.
 *
 * Every copy path a plan reads is listed in its `copyPaths`, so the same
 * list can be handed to tools/prune-copy.ts once the website no longer
 * asks for them.
 */

export type L = { ka: string; en: string };

export interface SeedRecord {
  key: string;
  order: number;
  data: Record<string, unknown>;
}

/** Reads one copy path in both languages; throws on a path that is not there. */
export type CopyReader = (path: string) => L;

export interface Plan {
  collection: string;
  /** every copy path `build` reads, and that the site stops reading with this change */
  copyPaths: string[];
  build: (copy: CopyReader) => SeedRecord[];
}

const fixed = (ka: string, en: string): L => ({ ka, en });

/* ------------------------------------------------------------- stories */

/** StudentStories' STORIES constant, as it stood (22.12). */
const STORIES = [
  { key: "one", img: "/photos/audience.webp" },
  { key: "two", img: "/photos/woman-green.webp" },
  { key: "three", img: "/photos/woman-teal.webp" },
  { key: "four", img: "/photos/man-check.webp" },
];

const STORY_VIEWER = ["label", "open", "close", "prev", "next", "readMore"];

const homeStories: Plan = {
  collection: "homeStories",
  copyPaths: STORIES.map((s) => `stories.${s.key}.title`),
  build: (copy) =>
    STORIES.map((story, order) => ({
      key: `story-${story.key}`,
      order,
      data: {
        title: copy(`stories.${story.key}.title`),
        image: story.img,
        position: "center",
        video: null,
        seconds: null,
        href: null,
        linkLabel: null,
      },
    })),
};

const homeStoriesSection: Plan = {
  collection: "homeStoriesSection",
  copyPaths: [
    "stories.heading",
    "stories.author",
    ...STORY_VIEWER.map((leaf) => `stories.viewer.${leaf}`),
  ],
  build: (copy) => [
    {
      key: "default",
      order: 0,
      data: {
        heading: copy("stories.heading"),
        author: copy("stories.author"),
        avatar: "/ibsu-logo-color.png",
        href: "/student",
        readMore: copy("stories.viewer.readMore"),
        seconds: 6,
        tone: "blue",
        columns: "4",
        labels: {
          label: copy("stories.viewer.label"),
          open: copy("stories.viewer.open"),
          close: copy("stories.viewer.close"),
          prev: copy("stories.viewer.prev"),
          next: copy("stories.viewer.next"),
          // new with the video stories; nothing in the copy said these
          mute: fixed("ხმის გამორთვა", "Mute"),
          unmute: fixed("ხმის ჩართვა", "Unmute"),
        },
      },
    },
  ],
};

export const PLANS: Plan[] = [homeStories, homeStoriesSection];
