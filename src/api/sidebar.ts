import type { AgentsMeters, DocCard } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import { idleSkills, stillShort } from "../core/folder.ts";
import { NOT_KEPT, pausedIn } from "../core/mirrors.ts";
import type { AgentHook, Seen, SeenHook } from "../core/tree.ts";
import { treeOf } from "../core/tree.ts";
import { agentRows, agentsState, hookOf, hooksHeld, metersOf } from "./agents.ts";
import { docsIn, foldersHeld } from "./docs.ts";
import { keptByMirrors } from "./mirrors.ts";

const TREE = "agents";

const seen = (hooks: readonly AgentHook[], all: AgentsMeters | null): Promise<SeenHook[]> =>
  Promise.all(
    hooks.map(async (hook) => ({
      hook,
      look: await hookOf(hook.id).catch(() => null),
      meter: all?.hooks.find((one) => one.doc === hook.id),
    })),
  );

const docsUnder = async (folder: string | null): Promise<readonly DocCard[]> => {
  const docs = folder ? await docsIn(folder) : [];
  return docs.filter((one) => !one.archived && !one.pageOf);
};

/** All the sidebar says; the hooks only when the person lets it read them. */
export async function readSidebar(
  readsHooks: boolean,
  has: (permission: string) => boolean,
): Promise<Omit<Seen, "makes" | "opens" | "brings" | "forAll" | "idleFirst">> {
  const [told, rows, held, folders, all, waiting, readers, kept] = await Promise.all([
    agentsState(),
    agentRows(),
    readsHooks ? hooksHeld() : [],
    foldersHeld(),
    metersOf("change").catch(() => null),
    call("agents.getWaiting", {}).catch(() => null),
    call("agents.getReaders", {}).catch(() => null),
    keptByMirrors(has).catch(() => NOT_KEPT),
  ]);
  const state = pausedIn(told, kept);
  const [docs, hooks] = await Promise.all([docsUnder(state.folder), seen(held, all)]);
  return {
    state,
    rows,
    hooks,
    folders,
    docs,
    home: state.home,
    short: stillShort(readers?.short ?? []).length,
    idle: idleSkills({ state, rows, docs, folders, meters: all }),
    memories: waiting?.memories ?? [],
  };
}

/** Takes options of the plugin out of the menu of the folder. */
export const hideOptions = (ids: readonly string[]) =>
  call("ui.setItems", { items: ids.map((id) => ({ kind: "bar", id, hidden: true })) });
export const drawTree = (all: Seen) => call("tree.show", { tree: TREE, rows: treeOf(all) });
