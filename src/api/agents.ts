import type {
  AgentWhom,
  HookEntry,
  TistyMethods,
} from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import type { AgentHook } from "../core/tree.ts";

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
export const setHook = (id: string, on: boolean, distro?: string) =>
  call("agents.setHook", distro ? { id, on, distro } : { id, on });
export const runHook = (id: string, distro?: string) =>
  call("agents.runHook", distro ? { id, distro } : { id });
/** Opens Tisty's window to bring files: looking again, with what is new already marked. */
export const openImport = () => call("agents.openImport", {});
export const lookAgain = () => call("agents.openImport", { again: true });
export const setHookEntry = (id: string, { agent, path }: HookEntry, what: EntryTurn) =>
  call("agents.setHookEntry", { id, agent, path, do: what });
