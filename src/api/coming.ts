import type { Answered } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import type { SkillHeader } from "../core/skill-head.ts";
import type { Trigger } from "../core/trigger.ts";

// Until Tisty's sdk brings these calls, their shapes are the ones it has said they will have.
const ask = call as unknown as <T>(method: string, args: object) => Promise<T>;

export const setHeader = (id: string, print: string, { name, description }: SkillHeader) =>
  ask<Answered>("agents.setHeader", { id, print, name, about: description });
export const setTrigger = (id: string, print: string, trigger: Trigger) =>
  ask<Answered>("agents.setHeader", { id, print, ...trigger });
export const setEditing = (on: boolean) => ask<null>("card.setEditing", { on });
