import type { AgentsState, Answer, Hello } from "tisty-api";
import { call, onAsked } from "../../sdk/bridge.ts";
import type { Changes, Draft, HookAgent, Pressed, Settled } from "../core/coming.ts";
import type { SkillHeader } from "../core/skill-head.ts";
import type { Trigger } from "../core/trigger.ts";
import { pages } from "./docs.ts";

// Until Tisty's sdk brings these calls, their shapes are the ones it has said they will have.
const ask = call as unknown as <T>(method: string, args: object) => Promise<T>;

interface Answered {
  readonly answer: Answer;
}

export const changesOf = (id: string) => ask<Changes>("agents.getChanges", { id });
export const resolveChange = (id: string, kind: Settled, print: string, pressed: Pressed) =>
  ask<Answered>("agents.resolveChange", { id, kind, print, pressed });
export const setHeader = (id: string, print: string, { name, description }: SkillHeader) =>
  ask<Answered>("agents.setHeader", { id, print, name, about: description });
export const setTrigger = (id: string, print: string, trigger: Trigger) =>
  ask<Answered>("agents.setHeader", { id, print, ...trigger });
export const keepTheirs = (id: string, path: string) =>
  ask<Answered>("agents.keep", { id, path, keep: "theirs" });
export const setSync = (on: boolean, agent?: string) =>
  ask<Answered>("agents.setSync", agent === undefined ? { on } : { on, agent });
export const runSync = () => ask<Answered>("agents.runSync", {});
export const setEditing = (on: boolean) => ask<null>("card.setEditing", { on });
export const openHistory = (id: string) => ask<null>("ui.open", { kind: "history", id });
export const hookAgentsIn = (state: AgentsState): readonly HookAgent[] =>
  (state as { readonly hookAgents?: readonly HookAgent[] }).hookAgents ?? [];

interface Drafts {
  readonly items: readonly Draft[];
  readonly next: string | null;
}
export const draftsHeld = async (): Promise<readonly Draft[]> =>
  (await pages((after) => ask<Drafts>("agents.listDrafts", after))).flatMap(({ items }) => items);
export const resolveDraft = ({ id, print }: Draft, pressed: Pressed) =>
  ask<Answered & { readonly id: string | null }>("agents.resolveDraft", { id, print, pressed });

interface FolderTold {
  readonly folder: string | null;
  /** The window the page opens with, by the name the plugin gave it. */
  readonly open: string | null;
}

export const folderIn = (said: Hello): FolderTold | undefined =>
  (said as { readonly folder?: FolderTold }).folder;
export const onFolder = (heard: (told: FolderTold) => void) =>
  (onAsked as unknown as (method: string, run: typeof heard) => void)("folder.changed", heard);
