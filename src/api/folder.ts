import type { AgentWhom } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import {
  type Awaited,
  type Awaiting,
  awaitingIn,
  type FolderRead,
  type FoundHook,
  inTurn,
  type NewHook,
  type NewSkill,
  stillShort,
  writtenHere,
} from "../core/folder.ts";
import { docPausedIn, NOT_KEPT, pausedIn } from "../core/mirrors.ts";
import { agentDoc, agentRows, agentsState, draftsHeld, meters } from "./agents.ts";
import { docsIn, foldersHeld } from "./docs.ts";
import { keptByMirrors } from "./mirrors.ts";

const orElse = <T>(reading: Promise<T>, without: T): Promise<T> => reading.catch(() => without);

/** All the page of the folder says. The state and the documents have to be read; of the rest, only the drafts are told when they are missed. */
export async function readFolder(has: (permission: string) => boolean): Promise<FolderRead> {
  const [told, rows, folders, drafts, waiting, readers, all, kept] = await Promise.all([
    agentsState(),
    agentRows(),
    foldersHeld(),
    draftsHeld().then(
      (drafts) => ({ drafts }),
      (why: unknown) => ({ drafts: [], draftsFailed: why }),
    ),
    orElse(call("agents.getWaiting", {}), { files: null, fresh: 0, memories: [] }),
    orElse(call("agents.getReaders", {}), { readers: [], short: [] }),
    orElse(meters(), null),
    orElse(keptByMirrors(has), null),
  ]);
  const state = pausedIn(told, kept ?? NOT_KEPT);
  const docs = state.folder ? await docsIn(state.folder) : [];
  return {
    state,
    rows,
    folders,
    docs: docs.filter((one) => !one.archived && !one.pageOf),
    ...drafts,
    filesWaiting: waiting.files?.length ?? 0,
    filesNew: waiting.fresh,
    memoriesWaiting: waiting.memories,
    short: stillShort(readers.short),
    unasked: readers.readers.filter((one) => one.said === "unasked"),
    meters: all,
    hookAgents: state.hookAgents,
    kept,
  };
}

/** Which documents wait for the person, and why. Tisty tells it of one at a time, so each change is told as it is found. */
export async function readAwaited(
  read: FolderRead,
  before: Awaited | null,
  tell: (sofar: Awaited) => void,
): Promise<Awaited> {
  const docs: Awaiting[] = [];
  const rest = new Map(before?.docs.map((one) => [one.id, one]));
  let isWhole = true;
  // Once one is settled, that none waits rests on the others, which are still to be looked at again.
  let stands = before?.isWhole ?? false;
  for (const { id } of inTurn(writtenHere(read))) {
    try {
      const told = await agentDoc(id);
      const doc = told && docPausedIn(id, told, read.kept ?? NOT_KEPT);
      const found = doc && awaitingIn(id, doc);
      if (found) docs.push(found);
      const waited = rest.delete(id);
      if (waited && !found) stands = false;
      if (waited || found) tell({ docs: [...docs, ...rest.values()], isWhole: stands });
    } catch {
      isWhole = false;
    }
  }
  return { docs, isWhole };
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
