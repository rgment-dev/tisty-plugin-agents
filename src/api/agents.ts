import type {
  AgentDoc,
  AgentDraft,
  AgentKeep,
  AgentLeaning,
  AgentWaits,
  AgentWhom,
  HookEntry,
  MeterPeriod,
  ShortAnswer,
  TistyMethods,
} from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";
import type { SkillHeader } from "../core/skill-head.ts";
import type { AgentHook } from "../core/tree.ts";
import type { NewHook, NewSkill } from "../core/folder.ts";
import type { Trigger } from "../core/trigger.ts";
import type { Mirrored } from "../core/mirrors.ts";
import { pauseDoc, pauseMirrors, type Round, runMirrors } from "./mirrors.ts";

export type EntryTurn = TistyMethods["agents.setHookEntry"]["args"]["do"];
export type Side = Exclude<AgentKeep, "copy">;

export const agentsState = () => call("agents.check", {});
export const agentRows = async () => (await call("agents.list", {})).items;
export const agentDoc = (id: string) => call("agents.get", { id });
export const meters = () => call("agents.getMeters", {});
/** The figures of that period. A Tisty that knows of none refuses to be asked for one, and tells its month. */
export const metersOf = (period: MeterPeriod) =>
  call("agents.getMeters", { period }).catch((why: unknown) => {
    if (why instanceof Refused && why.why === "invalid") return meters();
    throw why;
  });
export const diffOf = (id: string, path: string) => call("agents.getDiff", { id, path });
export const planOf = async (name: string, to: AgentWhom, from: AgentWhom) =>
  (await call("agents.planSkill", { name, from, to })).items;
export const fileOf = async (id: string, path: string, copy?: number) =>
  (await call("agents.getCopy", copy === undefined ? { id, path } : { id, path, copy })).body.text;

export const hooksHeld = async (): Promise<readonly AgentHook[]> => {
  const { items } = await call("agents.listHooks", { kind: "tisty" });
  return items.filter((one): one is AgentHook => "id" in one);
};
export const hookOf = (id: string, distro?: string) =>
  call("agents.getHook", distro ? { id, distro } : { id });

// Tisty takes what asks the person only within a second of their click: nothing is awaited before these.
export const createRule = (to: string) => call("agents.createRule", { to });
export const createSkill = (asked: NewSkill, everyone: boolean) =>
  call("agents.createSkill", { ...asked, everyone });
export const createHook = (asked: NewHook) => call("agents.createHook", { kind: "new", ...asked });
export const copyRule = (id: string, to: string) => call("agents.copyRule", { id, to });
export const moveSkill = (id: string, to: AgentWhom) => call("agents.moveSkill", { id, to });
/** A skill goes with all its documents, and what waits for its first yes is asked for: neither is only a pause. */
export const setHere = (id: string, here: boolean, doc?: AgentDoc, kept?: Mirrored) =>
  kept?.pauses && doc && doc.kind !== "skill" && !(here && doc.here !== "declined")
    ? pauseDoc(id, here)
    : call("agents.setHere", { id, here });
export const addLead = () => call("agents.addLead", {});
export const keep = (id: string, path: string, side: Side) =>
  call("agents.keep", { id, path, keep: side });
export const putBack = (id: string, path: string, copy: number) =>
  call("agents.keep", { id, path, keep: "copy", copy });
export const setHook = (id: string, on: boolean, distro?: string) =>
  call("agents.setHook", distro ? { id, on, distro } : { id, on });
export const setMeterMark = (id: string, on: boolean) => call("agents.setMeterMark", { id, on });
export const runHook = (id: string, distro?: string) =>
  call("agents.runHook", distro ? { id, distro } : { id });
/** What waits for the person's yes in a document, beside what it was before. */
export const changesOf = (id: string) => call("agents.getChanges", { id });
export const resolveChange = (
  id: string,
  kind: AgentWaits,
  print: string,
  leaning: AgentLeaning,
) => call("agents.resolveChange", { id, kind, print, leaning });
export const draftsHeld = async () => (await call("agents.listDrafts", {})).items;
export const resolveDraft = ({ id, print }: AgentDraft, leaning: AgentLeaning) =>
  call("agents.resolveDraft", { id, print, leaning });
export const setHeader = (id: string, print: string, { name, description }: SkillHeader) =>
  call("agents.setHeader", { id, print, name, about: description });
export const setTrigger = (id: string, print: string, trigger: Trigger) =>
  call("agents.setHeader", { id, print, ...trigger });
/** Pauses or resumes the files of an assistant, or of all. */
export const setSync = (on: boolean, agent?: string, kept?: Mirrored) =>
  kept?.pauses
    ? pauseMirrors(on, agent)
    : call("agents.setSync", agent === undefined ? { on } : { on, agent });
/** Opens Tisty's window to bring files: looking again, with what is new already marked. */
export const openImport = () => call("agents.openImport", {});
export const lookAgain = () => call("agents.openImport", { again: true });
/** Gives them to every assistant, or leaves them as they are and asks no more. */
export const resolveShort = (ids: readonly string[], answer: ShortAnswer) =>
  call("agents.resolveShort", { ids, answer });
export const runSync = (kept?: Mirrored): Promise<Round> =>
  kept?.isKept ? runMirrors() : call("agents.runSync", {});
export const setHookEntry = (id: string, { agent, path }: HookEntry, what: EntryTurn) =>
  call("agents.setHookEntry", { id, agent, path, do: what });
