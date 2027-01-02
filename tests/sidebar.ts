import type { TestContext } from "node:test";
import type { Frame } from "playwright-core";
import type { AgentsState, TreeRow } from "tisty-api";
import { type Answers, lookIn, type Mine, tisty } from "../sdk/simulated.mjs";
import { activityBy, called, docCard, folder, founded, opens, quiet, readOf, row, slowActivity } from "./agents.ts";
import { fenced, hooksTold, type HookWorld, registeredWorld } from "./hooked.ts";
import { docsOf } from "./held.ts";

/** What the simulated Tisty holds for the sidebar; a test changes it between two tellings. */
export interface Held {
  made: string | null;
}

/** How what Tisty has of its own stands, and nothing else of what that call tells. */
const OWN: AgentsState = {
  folder: null,
  home: null,
  held: 0,
  consented: false,
  allOn: false,
  doorOpen: true,
  agents: [],
  hookAgents: [],
  own: "off",
};

/** Hooks registered here, each by its document. */
const hooksOf = (names: readonly string[]) =>
  Object.fromEntries(names.map((name) => [name, registeredWorld({ name: `${name}.sh` })]));

const hookRow = (name: string) => docsOf([row(name, { kind: "hook", name: `${name}.sh` })]);

const wordsOf = (name: string, { script, fields }: HookWorld) => ({
  ...readOf(`---\nagent: x\n---\n${fenced(script)}`),
  id: name,
  fields: { ...fields, agent: `global/hook/${name}.sh` },
});

export const sidebarAnswers = (held: Held = { made: "new-doc" }, names: readonly string[] = ["guard"]): Answers => {
  const hooks = hooksOf(names);
  const { answers, places, mirrors } = hooksTold(hooks);
  return {
    ...answers,
    "docs.get": ({ id }) => wordsOf(id, hooks[id]),
    "places.list": { items: places, next: null },
    "mirror.list": { items: mirrors, next: null },
  "agents.check": OWN,
  "activity.get": activityBy((doc) => (doc === "guard" ? slowActivity() : null)),
  "docs.listFolders": {
    items: [
      folder("root", null, "AGENTS"),
      folder("g", "root", "Global"),
      folder("mine", "root", "This computer", "this"),
      folder("claude", "mine", "claude", "this"),
    ],
    next: null,
  },
  "docs.list": ({ after }) =>
    after
      ? { items: [docCard("second", "claude")], apart: [], next: null }
      : {
          items: [
            ...docsOf([row("a")]),
            ...names.flatMap(hookRow),
            docCard("first", "mine"),
            docCard("old", "mine", { archived: true }),
            docCard("page", "mine", { pageOf: "first" }),
          ],
          apart: [],
          next: "d2",
        },
  "docs.create": () => founded(held.made ? "done" : "declined", held.made ?? ""),
  };
};

export const told = (mine: Mine) =>
  called(mine, "tree.show")
    .filter((one) => one.refused === null)
    .map((one) => one.args as { tree: string; rows: readonly TreeRow[] });
export const shown = (mine: Mine) => told(mine).length;

interface How {
  readonly answers?: Answers;
  readonly without?: readonly string[];
}

/** The page behind the sidebar, open and done with what it does on opening. */
export async function sidebar(t: TestContext, { answers, without }: How = {}) {
  const held: Held = { made: "new-doc" };
  const mine = await tisty(t, { without, answers: { ...sidebarAnswers(held), ...answers } });
  const page: Frame = await opens(mine, "index.html");
  await quiet(mine);
  return {
    mine,
    page,
    held,
    run: async (command: string, choice?: string | null, agent?: string) => {
      const said = await mine.ask(page, "command.run", {
        command,
        choice: choice as string | undefined,
        ...(agent && { agent }),
      });
      await quiet(mine);
      return said;
    },
    changed: async (kind: "docs" | "tasks" | "sync") => {
      await mine.ask(page, "events.changed", { kind, items: [], more: false });
      await quiet(mine);
    },
    worn: async (language: string) => {
      await mine.ask(page, "look.changed", lookIn(language));
      await quiet(mine);
    },
  };
}
