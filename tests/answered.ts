import type { TestContext } from "node:test";
import type { Frame } from "playwright-core";
import type { ReviewCard } from "tisty-api";
import { type Answers, refuses } from "../sdk/simulated.mjs";
import { card, DOC, eventually, type How, type World } from "./agents.ts";

export const DENIED = "What Tisty says of denied, in the language of the person.";
export const no = refuses("denied");

export const HOOK_AGENTS = [
  { id: "claude-code", name: "Claude Code", connected: true },
  { id: "cursor", name: "Cursor", connected: false },
];

/** What Tisty lists of a proposal over the document of the card. */
export const review = (over: Partial<ReviewCard> = {}): ReviewCard => ({
  review: "agent-change:1",
  kind: "change",
  docKind: "doc",
  before: { doc: DOC },
  computer: null,
  fields: null,
  wordsFields: null,
  mirror: null,
  place: null,
  signs: [],
  by: { kind: "agent", name: "claude-code" },
  at: "2026-06-10T09:00:00Z",
  of: { doc: DOC },
  print: "q1",
  said: "Style",
  title: null,
  why: null,
  notes: [],
  mine: false,
  ...over,
});

export const RUNS = {
  cut: false,
  endings: false,
  veiled: 0,
  next: null,
  items: [
    { change: "same" as const, text: "one", was: 1, now: 1 },
    { change: "removed" as const, text: "two", was: 2, now: null },
    { change: "added" as const, text: "three", was: null, now: 2 },
  ],
};

/** A card whose Tisty answers all it asks the person for, unless a test says otherwise. */
export const answered = (
  t: TestContext,
  over: Partial<World> = {},
  answers: Answers = {},
  how: Omit<How, "answers"> = {},
) =>
  card(t, over, {
    ...how,
    answers: (world) => {
      const done = () => ({ answer: world.answer }) as const;
      return {
        "reviews.open": () => ({ ...done(), things: [] }),
        "history.compare": RUNS,
        "agents.setHeader": done,
        "agents.setSync": done,
        "agents.runSync": done,
        "card.setEditing": null,
        "ui.open": null,
        ...answers,
      };
    },
  });

export const alerted = (frame: Frame, within = "") =>
  eventually(
    async () =>
      (await frame.locator(`${within} [role=alert]`).allTextContents()).join().includes(DENIED),
    "the person is told why",
  );
