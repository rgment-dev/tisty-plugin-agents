import { call } from "../../sdk/bridge.ts";
import {
  type FolderRead,
  type FoundHook,
  ownSkills,
  shortIn,
} from "../core/folder.ts";
import { NOT_KEPT, pausedIn } from "../core/mirrors.ts";
import { unusedOf } from "./activity.ts";
import { agentRows, agentsState, hooksHeld } from "./agents.ts";
import { docsIn, foldersHeld } from "./docs.ts";
import type { Files } from "./files.ts";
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
export async function readFolder(has: (permission: string) => boolean, files: Files): Promise<FolderRead> {
  const [told, rows, folders, proposed, left, hooks, kept, places] = await Promise.all([
    agentsState(),
    agentRows(),
    foldersHeld(),
    proposedIn(has),
    leftShort(has),
    has("agents.hooks") ? orElse(hooksHeld(), null) : [],
    orElse(keptByMirrors(has), null),
    orElse(placesGiven(), []),
  ]);
  const state = pausedIn(told, kept ?? NOT_KEPT);
  const held = state.folder ? await docsIn(state.folder) : [];
  const docs = held.filter((one) => !one.archived && !one.pageOf);
  const own = { state, rows, docs, folders };
  return {
    state,
    rows,
    folders,
    docs,
    ...proposed,
    offered: await orElse(files.offered({ places, rows, kept: kept ?? NOT_KEPT }, has), null),
    short: shortIn(own, places, left),
    idle: await unusedOf(ownSkills(own), has),
    hookAgents: state.hookAgents,
    hooks,
    kept,
    places,
  };
}

export const hooksFound = async (): Promise<readonly FoundHook[]> => {
  const { items } = await call("agents.listHooks", { kind: "found" });
  return items.filter((one): one is FoundHook => one.kind === "found");
};

// Tisty takes what asks the person only within a second of their click: nothing is awaited before these.
export const bringHook = (key: string) => call("agents.createHook", { kind: "found", key });
