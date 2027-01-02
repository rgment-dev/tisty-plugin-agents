import type { TestContext } from "node:test";
import type { Frame } from "playwright-core";
import type { AgentDraft, AgentRow, AgentsState, DocListed, ReviewCard } from "tisty-api";
import { type Answers, lookIn, type Mine, tisty } from "../sdk/simulated.mjs";
import { docCard, eventually, folder, nap, opens, quiet, row, state, type World } from "./agents.ts";
import { HOOK_AGENTS, review } from "./answered.ts";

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

export const DRAFT: AgentDraft = {
  id: "d1",
  print: "dp",
  kind: "rule",
  name: "commits",
  at: "2026-06-10T09:00:00Z",
  via: "claude-code",
};

/** What Tisty lists of that draft among all that waits. */
export const asksToMake = (over: Partial<ReviewCard> = {}): ReviewCard =>
  review({ review: "agent-draft:1", kind: "new", of: null, print: DRAFT.print, at: DRAFT.at, ...over });

export const holding = (rows: readonly AgentRow[], docs: readonly DocListed[]) => ({
  "agents.list": { items: rows, next: null },
  "docs.list": { items: docs, apart: [], next: null },
});

// It shows before it looks at its documents one at a time.
const LOOKS_AFTER_MS = 350;
const SCREEN = { width: 1200, height: 1700 };
const ROOM = { width: "900px", height: "1600px" };

interface How {
  readonly without?: readonly string[];
  readonly founds?: boolean;
  /** The window of its own it opens at. */
  readonly open?: string;
}

/** The page of the folder, read and drawn. Its Tisty answers all of it, unless a test says otherwise. */
export async function folderPage(
  t: TestContext,
  answers: Answers = {},
  { without, founds, open }: How = {},
) {
  const told: { answer: World["answer"] } = { answer: "done" };
  const made = () => ({ answer: told.answer, id: "made" });
  const done = () => ({ answer: told.answer });
  const mine: Mine = await tisty(t, {
    without: founds ? without : [...(without ?? []), "docs.organize"],
    answers: {
      "agents.check": CHECKED,
      "docs.listFolders": { items: FOLDERS, next: null },
      ...holding([row("style", { label: "Style" })], [paper("style", "all")]),
      "agents.listDrafts": { items: [], next: null },
      "agents.get": null,
      "docs.create": () => ({ ...made(), print: "", entry: null, review: null, things: [] }),
      "agents.createHook": made,
      "reviews.list": { items: [asksToMake()], next: null },
      "reviews.open": () => ({ ...done(), things: told.answer === "done" ? [{ doc: "made" }] : [] }),
      "agents.openImport": () => ({ answer: told.answer, brought: 1 }),
      "agents.moveSkill": done,
      "agents.resolveShort": done,
      "agents.setSync": done,
      "agents.runSync": done,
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
  await nap(LOOKS_AFTER_MS);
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
