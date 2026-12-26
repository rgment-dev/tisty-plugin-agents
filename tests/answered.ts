import type { TestContext } from "node:test";
import type { Frame } from "playwright-core";
import type { AgentDoc, AgentWords } from "tisty-api";
import { type Answers, refuses } from "../sdk/simulated.mjs";
import { card, eventually, type How, type World } from "./agents.ts";

export const DENIED = "What Tisty says of denied, in the language of the person.";
export const no = refuses("denied");

export const HOOK_AGENTS = [
  { id: "claude-code", name: "Claude Code", connected: true },
  { id: "cursor", name: "Cursor", connected: false },
];

export const proposed = (over: Partial<NonNullable<AgentDoc["proposal"]>> = {}) => ({
  via: "claude-code",
  at: "2026-06-10T09:00:00Z",
  print: "q1",
  against: null,
  retimed: null,
  stale: false,
  unfit: null,
  ...over,
});

export const waiting = (over: Partial<AgentWords> = {}): AgentWords => ({
  print: "w1",
  lines: [
    { side: "same", text: "one" },
    { side: "tisty", text: "two" },
    { side: "file", text: "three" },
  ],
  more: false,
  against: null,
  signals: [],
  ...over,
});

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
        "agents.getChanges": { proposal: waiting(), unagreed: waiting({ print: "u1" }) },
        "agents.resolveChange": done,
        "agents.setHeader": done,
        "agents.keep": done,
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
