import type { TestContext } from "node:test";
import type { Frame } from "playwright-core";
import type { DocListed, MirrorPaused, ReviewCard } from "tisty-api";
import { type Answers, lookIn, type Mine, tisty } from "../sdk/simulated.mjs";
import type { Row } from "../src/core/held.ts";
import { doc, docCard, eventually, folder, founded, opens, places, quiet, row, settled, type Shown, type World } from "./agents.ts";
import { review } from "./answered.ts";
import { docsOf, headOf } from "./held.ts";
import { mirroredOf } from "./mirrored.ts";

const WHOLE: MirrorPaused = { by: "plugin", of: null, place: null };

interface Synced {
  /** The assistants whose folder was given: those written in, and those paused. */
  readonly on?: readonly string[];
  readonly off?: readonly string[];
  /** Whether the person stopped it all. */
  readonly isStopped?: boolean;
}

/** The folders that were given, with what goes in them kept by a mirror. */
export const synced = ({ on = ["claude"], off = ["codex"], isStopped = false }: Synced = {}) => ({
  "places.list": places(...on, ...off),
  "mirror.list": {
    items: mirroredOf(doc({ places: [] })).map((one) => ({
      ...one,
      paused: [...(isStopped ? [WHOLE] : []), ...off.map((place) => ({ ...WHOLE, place }))],
    })),
    next: null,
  },
});

/** Nothing made nor kept yet. */
export const UNBROUGHT = {
  "docs.listFolders": { items: [], next: null },
  "places.list": { items: [], next: null },
  "mirror.list": { items: [], next: null },
};

export const FOLDERS = [
  folder("root", null, "AGENTS"),
  folder("all", "root", "Global"),
  folder("home", "root", "This computer", "this"),
  folder("claude", "home", "Claude", "this"),
];

export const paper = (id: string, inside: string, over: Partial<DocListed> = {}) =>
  docCard(id, inside, { title: id, changedAt: null, ...over });

export const skillRow = (name: string, over: Partial<Row> = {}) =>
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

/** What AGENTS holds: those documents, with the headers that make the rows, and a document for each row that has none. */
export const holding = (rows: readonly Row[], docs: readonly DocListed[] = []) => {
  const headed = docs.map((one) => {
    const its = rows.find(({ id }) => id === one.id);
    return its ? { ...one, ...headOf(its) } : one;
  });
  const alone = rows.filter(({ id }) => !docs.some((one) => one.id === id));
  return { "docs.list": { items: [...headed, ...docsOf(alone)], apart: [], next: null } };
};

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
      ...synced(),
      "docs.listFolders": { items: FOLDERS, next: null },
      ...holding([row("style", { label: "Style" })], [paper("style", "all")]),
      "docs.create": () => founded(told.answer),
      "agents.createHook": made,
      "reviews.list": { items: [], next: null },
      "reviews.open": () => ({ ...done(), things: told.answer === "done" ? [{ doc: "made" }] : [] }),
      "docs.setFields": () => settled(told.answer),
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
