import type { AgentsState, Answer } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import type { Changes, HookAgent, Leaning, Settled } from "../core/coming.ts";
import type { SkillHeader } from "../core/skill-head.ts";
import type { Trigger } from "../core/trigger.ts";

// Until Tisty's sdk brings these calls, their shapes are the ones it has said they will have.
const ask = call as unknown as <T>(method: string, args: object) => Promise<T>;

interface Answered {
  readonly answer: Answer;
}

export const changesOf = (id: string) => ask<Changes>("agents.getChanges", { id });
export const resolveChange = (id: string, kind: Settled, print: string, leaning: Leaning) =>
  ask<Answered>("agents.resolveChange", { id, kind, print, leaning });
export const setHeader = (id: string, print: string, { name, description }: SkillHeader) =>
  ask<Answered>("agents.setHeader", { id, print, name, about: description });
export const setTrigger = (id: string, print: string, trigger: Trigger) =>
  ask<Answered>("agents.setHeader", { id, print, ...trigger });
export const keepTheirs = (id: string, path: string) =>
  ask<Answered>("agents.keep", { id, path, keep: "theirs" });
export const setEditing = (on: boolean) => ask<null>("card.setEditing", { on });
export const hookAgentsIn = (state: AgentsState): readonly HookAgent[] =>
  (state as { readonly hookAgents?: readonly HookAgent[] }).hookAgents ?? [];
