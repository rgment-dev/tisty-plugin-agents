import type { AgentWhom } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import {
  type Awaited,
  type Awaiting,
  awaitingIn,
  changesIn,
  type FolderRead,
  type FoundHook,
  inTurn,
  ownSkills,
  stillShort,
  writtenHere,
} from "../core/folder.ts";
import { docPausedIn, NOT_KEPT, pausedIn } from "../core/mirrors.ts";
import { unusedOf } from "./activity.ts";
import { agentDoc, agentRows, agentsState } from "./agents.ts";
import { docsIn, foldersHeld } from "./docs.ts";
import { leftShort } from "./founding.ts";
import { keptByMirrors } from "./mirrors.ts";
import { placesGiven } from "./places.ts";
import { proposalsHeld } from "./reviews.ts";

const orElse = <T>(reading: Promise<T>, without: T): Promise<T> => reading.catch(() => without);

const proposedIn = async (
  has: (permission: string) => boolean,
): Promise<Pick<FolderRead, "proposals" | "proposalsFailed">> => {
  if (!has("reviews.read")) return { proposals: [] };
  return proposalsHeld().then(
    (proposals) => ({ proposals }),
    (why: unknown) => ({ proposals: [], proposalsFailed: why }),
  );
};

/** All the page of the folder says. The state and the documents have to be read; of the rest, only what the assistants propose is told when they are missed. */
export async function readFolder(has: (permission: string) => boolean): Promise<FolderRead> {
  const [told, rows, folders, proposed, waiting, readers, left, kept, places] = await Promise.all([
    agentsState(),
    agentRows(),
    foldersHeld(),
    proposedIn(has),
    orElse(call("agents.getWaiting", {}), { files: null, fresh: 0, memories: [] }),
    orElse(call("agents.getReaders", {}), { readers: [], short: [] }),
    leftShort(has),
    orElse(keptByMirrors(has), null),
    orElse(placesGiven(), []),
  ]);
  const state = pausedIn(told, kept ?? NOT_KEPT);
  const held = state.folder ? await docsIn(state.folder) : [];
  const docs = held.filter((one) => !one.archived && !one.pageOf);
  return {
    state,
    rows,
    folders,
    docs,
    ...proposed,
    filesWaiting: waiting.files?.length ?? 0,
    filesNew: waiting.fresh,
    memoriesWaiting: waiting.memories,
    short: stillShort(readers.short, left),
    unasked: readers.readers.filter((one) => one.said === "unasked"),
    idle: await unusedOf(ownSkills({ state, rows, docs, folders }), has),
    hookAgents: state.hookAgents,
    kept,
    places,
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
  const proposed = changesIn(read.proposals);
  // What is proposed is part of what waits, so none is said to be kept up without it.
  let isWhole = read.proposalsFailed === undefined;
  // Once one is settled, that none waits rests on the others, which are still to be looked at again.
  let stands = before?.isWhole ?? false;
  for (const { id } of inTurn(writtenHere(read))) {
    try {
      const told = await agentDoc(id);
      const doc = told && docPausedIn(id, told, read.kept ?? NOT_KEPT);
      const found = doc && awaitingIn(id, doc, proposed.has(id));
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
export const bringHook = (key: string) => call("agents.createHook", { kind: "found", key });
