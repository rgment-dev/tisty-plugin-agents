import type { AgentWhom } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import type { Draft, HookAgent } from "../core/coming.ts";
import type { FolderRead } from "../core/folder.ts";
import type { FoundHook, NewHook, NewSkill } from "../ui/folder/actions.ts";
import { agentRows, agentsState, meters } from "./agents.ts";
import { draftsHeld, hookAgents } from "./coming.ts";
import { docsIn, foldersHeld } from "./docs.ts";

const orElse = <T>(reading: Promise<T>, without: T): Promise<T> => reading.catch(() => without);

/** All the page of the folder says. The state and the documents have to be read; the rest is only missed. */
export async function readFolder(): Promise<FolderRead> {
  const [state, rows, folders, drafts, waiting, readers, all, agents] = await Promise.all([
    agentsState(),
    agentRows(),
    foldersHeld(),
    orElse<readonly Draft[]>(
      draftsHeld().then(({ items }) => items),
      [],
    ),
    orElse(call("agents.getWaiting", {}), { files: null, memories: [] }),
    orElse(call("agents.getReaders", {}), { readers: [], short: [] }),
    orElse(meters(), null),
    orElse<readonly HookAgent[]>(hookAgents(), []),
  ]);
  const docs = state.folder ? await docsIn(state.folder) : [];
  return {
    state,
    rows,
    folders,
    docs: docs.filter((one) => !one.archived && !one.pageOf),
    drafts,
    filesWaiting: waiting.files?.length ?? 0,
    memoriesWaiting: waiting.memories,
    short: readers.short,
    meters: all,
    hookAgents: agents,
  };
}

export const hooksFound = async (): Promise<readonly FoundHook[]> => {
  const { items } = await call("agents.listHooks", { kind: "found" });
  return items.filter((one): one is FoundHook => one.kind === "found");
};

export const planFor = async (name: string, to: AgentWhom) =>
  (await call("agents.planSkill", { name, to })).items;

// Tisty takes what asks the person only within a second of their click: nothing is awaited before these.
export const makeSkill = (asked: NewSkill, everyone: boolean) =>
  call("agents.createSkill", { ...asked, everyone });
export const makeHook = (asked: NewHook) => call("agents.createHook", { kind: "new", ...asked });
export const bringHook = (key: string) => call("agents.createHook", { kind: "found", key });
export const openImport = () => call("agents.openImport", {});
