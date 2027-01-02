import type { Activity, DocCard } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import { ownSkills, shortIn } from "../core/folder.ts";
import { NOT_KEPT, pausedIn } from "../core/mirrors.ts";
import { memoryFolders } from "../core/spots.ts";
import type { AgentHook, Seen, SeenHook } from "../core/tree.ts";
import { treeOf } from "../core/tree.ts";
import { type Has, sinceChangeOf, unusedOf } from "./activity.ts";
import { agentRows, agentsState, hookOf, hooksHeld } from "./agents.ts";
import { docsIn, foldersHeld } from "./docs.ts";
import type { Files } from "./files.ts";
import { leftShort } from "./founding.ts";
import { keptByMirrors } from "./mirrors.ts";
import { placesGiven } from "./places.ts";

const TREE = "agents";

const seen = async (
  hooks: readonly AgentHook[],
  has: Has,
): Promise<SeenHook[]> => {
  const counted = sinceChangeOf(hooks.map((one) => one.id), has).catch(
    (): ReadonlyMap<string, Activity> => new Map(),
  );
  return Promise.all(
    hooks.map(async (hook) => ({
      hook,
      look: await hookOf(hook.id).catch(() => null),
      counted: (await counted).get(hook.id),
    })),
  );
};

const docsUnder = async (folder: string | null): Promise<readonly DocCard[]> => {
  const docs = folder ? await docsIn(folder) : [];
  return docs.filter((one) => !one.archived && !one.pageOf);
};

/** All the sidebar says; the hooks only when the person lets it read them. */
export async function readSidebar(
  readsHooks: boolean,
  has: Has,
  files: Files,
): Promise<Omit<Seen, "makes" | "opens" | "brings" | "forAll" | "idleFirst">> {
  const [told, rows, held, folders, left, kept, places] = await Promise.all([
    agentsState(),
    agentRows(),
    readsHooks ? hooksHeld() : [],
    foldersHeld(),
    leftShort(has),
    keptByMirrors(has).catch(() => NOT_KEPT),
    placesGiven().catch(() => []),
  ]);
  const state = pausedIn(told, kept);
  const [docs, hooks] = await Promise.all([docsUnder(state.folder), seen(held, has)]);
  const own = { state, rows, docs, folders };
  const [idle, offered] = await Promise.all([
    unusedOf(ownSkills(own), has),
    files.offered({ places, rows, kept }, has, ["memory"]).catch(() => []),
  ]);
  return {
    state,
    rows,
    hooks,
    folders,
    docs,
    home: state.home,
    short: shortIn(own, places, left).length,
    idle,
    memories: memoryFolders(offered, folders, state.home),
  };
}

/** Takes options of the plugin out of the menu of the folder. */
export const hideOptions = (ids: readonly string[]) =>
  call("ui.setItems", { items: ids.map((id) => ({ kind: "bar", id, hidden: true })) });
export const drawTree = (all: Seen) => call("tree.show", { tree: TREE, rows: treeOf(all) });
