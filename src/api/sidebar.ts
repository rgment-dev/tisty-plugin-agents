import type { Activity } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import { ownSkills, shortIn } from "../core/folder.ts";
import { NOT_KEPT } from "../core/mirrors.ts";
import { memoryFolders } from "../core/spots.ts";
import { stanceOf } from "../core/stance.ts";
import type { AgentHook, Seen, SeenHook } from "../core/tree.ts";
import { treeOf } from "../core/tree.ts";
import { type Has, sinceChangeOf, unusedOf } from "./activity.ts";
import { hookOf, hooksHeld, ownState } from "./agents.ts";
import { agentsHeld } from "./docs.ts";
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

/** All the sidebar says; the hooks only when the person lets it read them. */
export async function readSidebar(
  readsHooks: boolean,
  has: Has,
  files: Files,
): Promise<Omit<Seen, "makes" | "opens" | "brings" | "forAll" | "idleFirst">> {
  const [held, listed, own, left, kept, places] = await Promise.all([
    agentsHeld(),
    readsHooks ? hooksHeld() : [],
    ownState().catch(() => null),
    leftShort(has),
    keptByMirrors(has).catch(() => NOT_KEPT),
    placesGiven().catch(() => []),
  ]);
  const { rows, docs, folders, home } = held;
  const read = { state: stanceOf(held, kept, places), rows, docs, folders };
  const [hooks, idle, offered] = await Promise.all([
    seen(listed, has),
    unusedOf(ownSkills(read), has),
    files.offered({ places, rows, kept }, has, ["memory"]).catch(() => []),
  ]);
  return {
    ...read,
    own,
    hooks,
    home,
    short: shortIn(read, places, left).length,
    idle,
    memories: memoryFolders(offered, folders, home),
  };
}

/** Takes options of the plugin out of the menu of the folder. */
export const hideOptions = (ids: readonly string[]) =>
  call("ui.setItems", { items: ids.map((id) => ({ kind: "bar", id, hidden: true })) });
export const drawTree = (all: Seen) => call("tree.show", { tree: TREE, rows: treeOf(all) });
