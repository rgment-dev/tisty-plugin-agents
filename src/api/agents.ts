import type {
  AgentDoc,
  AgentWhom,
  HookEntry,
  TistyMethods,
} from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import type { AgentHook } from "../core/tree.ts";
import type { Mirrored } from "../core/mirrors.ts";
import { pauseDoc, pauseMirrors, type Round, runMirrors } from "./mirrors.ts";

export type EntryTurn = TistyMethods["agents.setHookEntry"]["args"]["do"];

export const agentsState = () => call("agents.check", {});
export const agentRows = async () => (await call("agents.list", {})).items;
export const agentDoc = (id: string) => call("agents.get", { id });
export const planOf = async (name: string, to: AgentWhom, from: AgentWhom) =>
  (await call("agents.planSkill", { name, from, to })).items;

export const hooksHeld = async (): Promise<readonly AgentHook[]> => {
  const { items } = await call("agents.listHooks", { kind: "tisty" });
  return items.filter((one): one is AgentHook => "id" in one);
};
export const hookOf = (id: string, distro?: string) =>
  call("agents.getHook", distro ? { id, distro } : { id });

// Tisty takes what asks the person only within a second of their click: nothing is awaited before these.
/** A skill goes with all its documents, and what waits for its first yes is asked for: neither is only a pause. */
export const setHere = (id: string, here: boolean, doc?: AgentDoc, kept?: Mirrored) =>
  kept?.pauses && doc && doc.kind !== "skill" && !(here && doc.here !== "declined")
    ? pauseDoc(id, here)
    : call("agents.setHere", { id, here });
export const addLead = () => call("agents.addLead", {});
export const setHook = (id: string, on: boolean, distro?: string) =>
  call("agents.setHook", distro ? { id, on, distro } : { id, on });
export const runHook = (id: string, distro?: string) =>
  call("agents.runHook", distro ? { id, distro } : { id });
/** Pauses or resumes the files of an assistant, or of all. */
export const setSync = (on: boolean, agent?: string, kept?: Mirrored) =>
  kept?.pauses
    ? pauseMirrors(on, agent)
    : call("agents.setSync", agent === undefined ? { on } : { on, agent });
/** Opens Tisty's window to bring files: looking again, with what is new already marked. */
export const openImport = () => call("agents.openImport", {});
export const lookAgain = () => call("agents.openImport", { again: true });
export const runSync = (kept?: Mirrored): Promise<Round> =>
  kept?.isKept ? runMirrors() : call("agents.runSync", {});
export const setHookEntry = (id: string, { agent, path }: HookEntry, what: EntryTurn) =>
  call("agents.setHookEntry", { id, agent, path, do: what });
