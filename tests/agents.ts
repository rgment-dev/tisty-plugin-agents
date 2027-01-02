import "./browser.ts";
import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import type { Frame } from "playwright-core";
import type { Activity, AgentLine, DocRead, FolderCard, PlaceCard, ReviewCard, TistyMethods } from "tisty-api";
import { fenced, hooksTold, type HookWorld, hookWorld } from "./hooked.ts";
import { clashOf, copiesIn, foldersFor, given, mirroredOf, placesFor, runsOf, wordsOf } from "./mirrored.ts";
import { type Answers, type Mine, refuses, tisty } from "../sdk/simulated.mjs";
import { activityBy, DOC, docCard, fileCard, quietActivity } from "./samples.ts";
import { doc, type Shown } from "./shown.ts";

export * from "./samples.ts";
export * from "./shown.ts";
export { clashOf, given };

// A runner may stop for ten seconds with every browser at once.
const WAIT_MS = 30_000;
const LOOK_AGAIN_MS = 20;
const QUIET_MS = 150;
const ROOM = { width: "720px", height: "2600px", border: "0" };
const WRITES: ReadonlySet<string> = new Set([
  "agents.setHookEntry",
  "docs.append",
  "docs.create",
  "docs.setFields",
  "history.restore",
  "mirror.drop",
  "mirror.pause",
  "mirror.set",
  "places.ask",
  "processes.drop",
  "processes.keep",
  "processes.run",
  "reviews.open",
]);

type Ended = TistyMethods["processes.run"]["value"];

/** What the simulated Tisty knows; a test changes it and tells the card again. */
export interface World {
  shown: Shown | null;
  body: string;
  lines: readonly AgentLine[];
  more: boolean;
  hooked: HookWorld;
  activity: Activity | null;
  answer: "done" | "declined";
  ran: Partial<Ended>;
  /** What waits for the person over the document. */
  proposals: readonly ReviewCard[];
  /** What its header says, the folder it is in, and when it was last written. */
  held: Partial<Pick<DocRead, "changedAt" | "fields" | "folder">>;
  folders: readonly FolderCard[];
}

export const worldOf = (over: Partial<World> = {}): World => ({
  shown: doc(),
  body: "---\nagent: global/rule/style.md\n---\nUse tabs\n",
  lines: [],
  more: false,
  hooked: hookWorld(),
  activity: quietActivity(),
  answer: "done",
  ran: {},
  proposals: [],
  held: {},
  folders: [],
  ...over,
});

export const readOf = (text: string): DocRead => ({
  id: DOC,
  title: "Style",
  kind: "",
  pageOf: null,
  folder: null,
  language: null,
  tags: [],
  createdAt: null,
  changedAt: null,
  archived: false,
  flagged: false,
  locked: false,
  print: "p1",
  body: { text, cut: false },
  next: null,
  ideasFlagged: [],
  fields: {},
  wordsFields: null,
});

/** The folder of an assistant the person gave, and lets be looked in too. */
export const readable = (name: string): PlaceCard => ({ ...given(name), uses: ["out", "obeyed", "in", "read"] });

/** Those files, each in a folder that may be read, with what it says. */
export const filesIn = (told: Readonly<Record<string, string>>): Answers => {
  const all = Object.entries(told).map(([at, text]) => {
    const [place] = at.split("/", 1);
    return { of: { place, file: at.slice(place.length + 1) }, text };
  });
  const under = (place: string | undefined, file: string) => (one: (typeof all)[number]) =>
    one.of.place === place && (one.of.file === file || one.of.file.startsWith(`${file}/`));
  return {
    "places.list": { items: [...new Set(all.map(({ of }) => of.place))].map(readable), next: null },
    "files.list": ({ of: { place, file = "" } }) => ({
      items: all.filter(under(place, file)).map(({ of, text }) => fileCard(of.place, of.file, { bytes: text.length })),
      next: null,
    }),
    "files.read": ({ of, form }) => {
      const text = all.find(under(of.place, of.file ?? ""))?.text ?? "";
      if (form === "data" && text === "") return refuses("missing")();
      if (form === "data") return { of, content: { form, value: JSON.parse(text) }, next: null, print: "f1", unchecked: false, veiled: 0 };
      const content = form === "bytes" ? ({ form, bytes: Buffer.from(text).toString("base64") } as const) : ({ form: "text", text } as const);
      return { of, content, next: null, print: "f1", unchecked: false, veiled: text.includes("SECRET") ? 1 : 0 };
    },
  };
};

export const places = (...names: readonly string[]) => ({ items: names.map(given), next: null });

/** The folders given before. */
export const gave = (...names: readonly string[]) => ({ "places.list": places(...names) });

/** A person who gives those folders, and no other. */
export const gives = (...names: readonly string[]): Answers => ({
  "places.ask": { answer: "done", items: names.map(given) },
});

/** What Tisty says of a document it was asked to make, and of what it was asked to change. */
export const founded = (answer: World["answer"] = "done", id = "made") => ({
  answer,
  id: answer === "done" ? id : "",
  print: "",
  entry: null,
  review: null,
  things: [],
});
export const settled = (answer: World["answer"] = "done") => ({ answer, things: [], print: null, review: null });

/** What Tisty says of the words of the document of the card, or of another that goes to its files. */
export const docOf = (world: World, id = DOC): DocRead => {
  const { shown, hooked, held } = world;
  const isHook = shown?.kind === "hook" && id === DOC;
  const body = isHook ? `---\nagent: x\n---\n${fenced(hooked.script)}` : world.body;
  const words = { ...readOf(body), ...wordsOf(shown, body, id) };
  return { ...words, ...held, fields: { ...words.fields, ...(isHook && hooked.fields), ...held.fields } };
};

const hookTold = ({ shown, hooked }: World) => hooksTold(shown?.kind === "hook" ? { [DOC]: hooked } : {});

/** The folders the person gave, the ones of its hooks with all their uses. */
const placesOf = (world: World): readonly PlaceCard[] => {
  const its = hookTold(world).places;
  const named = new Map(its.map((one) => [one.place, one]));
  const given = placesFor(world.shown).map((one) => {
    const same = named.get(one.place);
    named.delete(one.place);
    return same ? { ...one, uses: [...new Set([...one.uses, ...same.uses])] } : one;
  });
  return [...given, ...named.values()];
};

/** The document of the card, as it is listed with the others. */
const listedOf = (world: World) => {
  const { id, title, fields, wordsFields, folder } = docOf(world);
  return world.shown ? [docCard(id, folder ?? "root", { title, fields, wordsFields })] : [];
};

export const answersOf = (world: World): Answers => {
  const done = () => ({ answer: world.answer });
  return {
    "docs.list": () => ({ items: listedOf(world), apart: [], next: null }),
    "docs.create": () => founded(world.answer),
    "docs.append": () => founded(world.answer),
    "docs.setFields": () => settled(world.answer),
    "docs.get": ({ id }) => docOf(world, id),
    "docs.listFolders": () => ({ items: [...foldersFor(world.shown), ...world.folders], next: null }),
    "reviews.list": () => ({ items: world.proposals, next: null }),
    "activity.get": activityBy(() => world.activity),
    "agents.getHook": () => world.hooked.look,
    "processes.list": () => hookTold(world).answers["processes.list"],
    "processes.keep": ({ scripts }) => ({ answer: world.answer, items: scripts.map((one) => ({ script: one.name, lines: [] })) }),
    "processes.drop": () => settled(world.answer),
    "platform.listWsl": () => hookTold(world).answers["platform.listWsl"],
    "store.getAll": (args) => hookTold(world).answers["store.getAll"](args),
    "history.compare": () => runsOf(world.lines, world.more),
    "history.list": ({ of }) => ({ items: copiesIn(world.shown, of), next: null }),
    "history.get": ({ of }) => ({ of, text: "the whole file", print: "p", next: null, veiled: 0 }),
    "history.restore": () => ({ ...done(), things: [], print: null, review: null }),
    "reviews.open": () => ({ ...done(), things: [] }),
    "places.list": () => ({ items: placesOf(world), next: null }),
    "mirror.list": () => ({ items: [...mirroredOf(world.shown), ...hookTold(world).mirrors], next: null }),
    "mirror.pause": () => settled(world.answer),
    "mirror.drop": () => settled(world.answer),
    "agents.setHookEntry": done,
    "processes.run": () => ({
      answer: world.answer,
      code: 0,
      error: { text: "", cut: false },
      timedOut: false,
      tookMs: 1,
      output: null,
      veiled: 0,
      ...world.ran,
    }),
  };
};

export const nap = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

// A person takes at least this long to read a question and turn it down.
export const READ_MS = 450;
export const turnedDown = async () => {
  await nap(READ_MS);
  return { answer: "declined" as const };
};

/** What a page says when Tisty answers no without asking. */
export const UNASKED = /You already said no to this, so Tisty did not ask you again/;

/** What a page does comes a moment after what set it off: it is looked at again until it is so. */
export async function eventually(isSo: () => boolean | Promise<boolean>, what: string) {
  const until = Date.now() + WAIT_MS;
  while (!(await isSo()) && Date.now() < until) await nap(LOOK_AGAIN_MS);
  assert.ok(await isSo(), what);
}

export async function becomes<T>(read: () => T | Promise<T>, expected: T) {
  const until = Date.now() + WAIT_MS;
  const same = async () => JSON.stringify(await read()) === JSON.stringify(expected);
  while (!(await same()) && Date.now() < until) await nap(LOOK_AGAIN_MS);
  assert.deepStrictEqual(await read(), expected);
}

const pages = new WeakMap<Mine, Frame[]>();

/** Opens a page and keeps it, so that `quiet` waits for what it has in hand. */
export async function opens(mine: Mine, ...how: Parameters<Mine["open"]>) {
  const frame = await mine.open(...how);
  pages.set(mine, [...(pages.get(mine) ?? []), frame]);
  return frame;
}

const turn = (on: Pick<Frame, "evaluate">) =>
  on.evaluate(() => new Promise<void>((done) => setTimeout(done)));

/** Waits until the plugin has stopped asking: a slow computer takes its turns late, so they are waited for too. */
export async function quiet(mine: Mine) {
  let before = -1;
  while (before !== mine.calls.length) {
    before = mine.calls.length;
    await nap(QUIET_MS);
    for (const frame of pages.get(mine) ?? []) {
      if (frame.isDetached()) continue;
      await turn(frame);
      await turn(frame.page());
      await turn(frame);
    }
  }
}

export const called = (mine: Mine, method: string) =>
  mine.calls.filter((one) => one.method === method);
export const sent = (mine: Mine, method: string) => called(mine, method).map((one) => one.args);
export const asked = (mine: Mine) =>
  mine.calls
    .filter((one) => WRITES.has(one.method))
    .map(({ method, args }) => ({ method, args: args as Record<string, unknown> }));

export const roomy = (frame: Frame) =>
  frame.page().evaluate((room) => {
    const held = document.querySelector("iframe");
    if (held) Object.assign(held.style, room);
  }, ROOM);

export const text = (frame: Frame) => frame.evaluate(() => document.body.textContent ?? "");
export const says = (frame: Frame, part: string) =>
  eventually(async () => (await text(frame)).includes(part), `it says ${part}`);

export const factOf = (frame: Frame, label: string) =>
  frame.evaluate(
    (wanted) =>
      [...document.querySelectorAll("dt")].find((one) => one.textContent === wanted)
        ?.nextElementSibling?.textContent ?? null,
    label,
  );

export const button = (frame: Frame, name: string) =>
  frame.getByRole("button", { name, exact: true, includeHidden: true });
export const offered = async (frame: Frame, name: string) =>
  (await button(frame, name).count()) > 0;
export const count = (frame: Frame, selector: string) => frame.locator(selector).count();
export const radio = (frame: Frame, label: string) =>
  frame.getByRole("radio", { name: new RegExp(`^${label}`) });
export const focused = (frame: Frame) =>
  frame.evaluate(() => document.activeElement?.textContent ?? null);

/** Puts these words where Tisty puts its own for a refusal, or takes them away. */
export const saying = (frame: Frame, said: string | null) =>
  frame.evaluate((words) => {
    const parse = JSON.parse;
    JSON.parse = (one: string) => {
      const read = parse(one);
      if (read?.error?.data) read.error.data.said = words ?? undefined;
      return read;
    };
  }, said);

export interface How {
  readonly answers?: Answers | ((world: World) => Answers);
  readonly without?: readonly string[];
  readonly language?: string;
  readonly locked?: boolean;
  readonly rowsAbove?: boolean;
}

export async function card(t: TestContext, over: Partial<World> = {}, how: How = {}) {
  const world = worldOf(over);
  const { language, without, locked = false, rowsAbove = false } = how;
  const mine = await tisty(t, {
    language,
    without,
    answers: {
      ...answersOf(world),
      ...(typeof how.answers === "function" ? how.answers(world) : how.answers),
    },
  });
  const open = async () => {
    const before = called(mine, "card.resize").length;
    const frame = await opens(mine, "card.html");
    await roomy(frame);
    await eventually(() => called(mine, "card.resize").length > before, "the card is drawn");
    await quiet(mine);
    return frame;
  };
  const tell = async (
    frame: Frame,
    changes: { doc?: string; locked?: boolean; rowsAbove?: boolean; editing?: boolean } = {},
  ) => {
    await mine.ask(frame, "card.changed", {
      doc: DOC,
      locked,
      editing: false,
      rowsAbove,
      ...changes,
    });
    await quiet(mine);
  };
  const frame = await open();
  if (locked || rowsAbove) await tell(frame);

  const press = async (name: string, at = 0, on = frame) => {
    await button(on, name).nth(at).click();
    await quiet(mine);
  };
  const shut = async () => {
    await frame.page().keyboard.press("Escape");
    await quiet(mine);
  };
  return {
    mine,
    frame,
    world,
    open,
    tell: (changes?: Parameters<typeof tell>[1], on = frame) => tell(on, changes),
    press,
    shut,
  };
}

/** A path as the card says it, with the slashes of the system the tests run on. */
export const onScreen = (path: string): string =>
  process.platform === "win32" ? path.replaceAll("/", "\\") : path;
