import type {
  HookEntry,
  TistyMethods,
} from "tisty-api";
import { call } from "../../sdk/bridge.ts";

export type EntryTurn = TistyMethods["agents.setHookEntry"]["args"]["do"];

/** How what Tisty has of its own for the assistants stands, as its Settings tell it. */
export const ownState = async () => (await call("agents.check", {})).own;

export const hookOf = (id: string) => call("agents.getHook", { id });

// Tisty takes what asks the person only within a second of their click: nothing is awaited before these.
export const runHook = (id: string, distro?: string) =>
  call("agents.runHook", distro ? { id, distro } : { id });
export const setHookEntry = (id: string, { agent, path }: HookEntry, what: EntryTurn) =>
  call("agents.setHookEntry", { id, agent, path, do: what });
