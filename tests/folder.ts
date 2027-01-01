import type { TestContext } from "node:test";
import type { Frame } from "playwright-core";
import type { AgentRow, AgentsState, DocListed, ReviewCard } from "tisty-api";
import { type Answers, lookIn, type Mine, tisty } from "../sdk/simulated.mjs";
import { doc, docCard, eventually, folder, founded, opens, quiet, row, settled, type Shown, state, type World } from "./agents.ts";
import { HOOK_AGENTS, review } from "./answered.ts";
import { mirroredOf } from "./mirrored.ts";

export const AGENTS = [
  { id: "claude", name: "Claude", on: true },
  { id: "codex", name: "Codex", on: false },
];

export const CHECKED: AgentsState = {
  ...state({ home: "home", agents: AGENTS, held: 3 }),
  hookAgents: HOOK_AGENTS,
};

export const FOLDERS = [
  folder("root", null, "AGENTS"),
  folder("all", "root", "Global"),
  folder("home", "root", "This computer"),
  folder("claude", "home", "Claude"),
];

export const paper = (id: string, inside: string, over: Partial<DocListed> = {}) =>
  docCard(id, inside, { title: id, changedAt: null, ...over });

export const skillRow = (name: string, over: Partial<AgentRow> = {}) =>
  row(name, { kind: "skill", name: `${name}/SKILL.md`, label: name, skill: name, ...over });

/** What Tisty lists of what an assistant asks to make. */
export const asksToMake = (over: Partial<ReviewCard> = {}): ReviewCard =>
  review({
    review: "agent-draft:1",
    kind: "new",
    of: null,
    print: "dp",
    title: "commits",
    fields: { agent: "claude/rule/commits.md" },
    ...over,
  });

export const holding = (rows: readonly AgentRow[], docs: readonly DocListed[]) => ({
  "agents.list": { items: rows, next: null },
  "docs.list": { items: docs, apart: [], next: null },
});

const SCREEN = { width: 1200, height: 1700 };
const ROOM = { width: "900px", height: "1600px" };

interface How {
  readonly without?: readonly string[];
  /** The window of its own it opens at. */
  readonly open?: string;
}

/** The page of the folder, read and drawn. Its Tisty answers all of it, unless a test says otherwise. */
export async function folderPage(
  t: TestContext,
  answers: Answers = {},
  { without, open }: How = {},
) {
  const told: { answer: World["answer"] } = { answer: "done" };
  const made = () => ({ answer: told.answer, id: "made" });
  const done = () => ({ answer: told.answer });
  const mine: Mine = await tisty(t, {
    without,
    answers: {
      "agents.check": CHECKED,
      "docs.listFolders": { items: FOLDERS, next: null },
      ...holding([row("style", { label: "Style" })], [paper("style", "all")]),
      "docs.create": () => founded(told.answer),
      "agents.createHook": made,
      "reviews.list": { items: [], next: null },
      "reviews.open": () => ({ ...done(), things: told.answer === "done" ? [{ doc: "made" }] : [] }),
      "docs.setFields": () => settled(told.answer),
      "mirror.list": { items: [], next: null },
      "ui.open": null,
      ...answers,
    },
  });
  const frame: Frame = await opens(mine, "folder.html", open ? { folder: { open } } : {});
  // A window is centred in the frame, so the frame has to fit in what the browser shows.
  await frame.page().setViewportSize(SCREEN);
  await frame.page().evaluate((room) => {
    const held = document.querySelector("iframe");
    if (held) Object.assign(held.style, { ...room, border: "0" });
  }, ROOM);
  await eventually(async () => (await frame.locator("main, [role=alert]").count()) > 0, "it is drawn");
  await quiet(mine);

  const press = async (name: string, at = 0) => {
    await frame.getByRole("button", { name, exact: true }).nth(at).click();
    await quiet(mine);
  };
  const inside = (name: string) =>
    frame.locator("dialog").getByRole("button", { name, exact: true });
  const askedToOpen = async (open: string | null) => {
    await mine.ask(frame, "folder.changed", { folder: "root", open });
    await quiet(mine);
  };
  const worn = async (language: string) => {
    await mine.ask(frame, "look.changed", lookIn(language));
    await quiet(mine);
  };
  return { mine, frame, told, press, inside, askedToOpen, worn };
}

/** The mirrors of several documents, with one assistant paused. */
export const keptWith = (all: Readonly<Record<string, Partial<Shown>>>) => ({
  "mirror.list": {
    items: Object.entries(all)
      .flatMap(([id, over]) => mirroredOf(doc(over), id))
      .map((one) => ({ ...one, paused: [...one.paused, { by: "plugin" as const, of: null, place: "codex" }] })),
    next: null,
  },
});
