import type { FieldsRead, HookEvent, HookTools } from "tisty-api";
import { hookAgents } from "./assistants.ts";
import { fieldOf, listed } from "./carried.ts";
import { onTools } from "./hook-rules.ts";

export const HOOK_EVENTS: readonly HookEvent[] = [
  "start",
  "prompt",
  "before-tool",
  "after-tool",
  "stop",
];
export const HOOK_TOOLS: readonly HookTools[] = ["any", "shell", "write", "mcp"];
/** What a hook may be written in, first what each system runs with nothing else installed. */
export const hookEndings = (isMac: boolean): readonly string[] =>
  isMac ? ["sh", "py", "js", "ps1"] : ["ps1", "sh", "py", "js"];
export const SECONDS = 10;
export const SECONDS_AT_MOST = 600;

/** When a hook runs, for how long at most, and in which assistants. */
export interface Trigger {
  readonly event: HookEvent;
  readonly tools: HookTools;
  readonly timeoutSeconds: number;
  readonly agents: readonly string[];
}

/** What a hook whose header says none is offered. */
export const NEW_TRIGGER: Trigger = { event: "before-tool", tools: "any", timeoutSeconds: SECONDS, agents: [] };

export const triggerFits = ({ agents, timeoutSeconds }: Trigger): boolean =>
  agents.length > 0 &&
  Number.isInteger(timeoutSeconds) &&
  timeoutSeconds >= 1 &&
  timeoutSeconds <= SECONDS_AT_MOST;

const HEADED = ["hook-event", "hook-tools", "hook-timeout", "hook-agents"] as const;
const AGENT = /^(?=.{1,40}$)[a-z0-9-]+(@[a-z0-9-]+)?$/;

/** When the header of a hook says it runs, or null for one that is half said: a hook half read never runs. */
export function triggerIn(fields: FieldsRead | null): Trigger | null {
  if (!fields) return null;
  const ours = Object.keys(fields).filter((one) => one.toLowerCase().startsWith("hook-"));
  const [events, tools, seconds, agents] = HEADED.map((one) => listed(fieldOf(fields, one)).map((said) => said.trim()));
  if (ours.length !== HEADED.length || [events, tools, seconds].some((one) => one.length !== 1)) return null;
  if (!/^\d+$/.test(seconds[0])) return null;
  const event = HOOK_EVENTS.find((one) => one === events[0]);
  const kind = HOOK_TOOLS.find((one) => one === tools[0]);
  if (!event || !kind || (!onTools(event) && kind !== "any") || !agents.every((one) => AGENT.test(one))) return null;
  const trigger = { event, tools: kind, timeoutSeconds: Number(seconds[0]), agents: [...new Set(agents)] };
  return triggerFits(trigger) ? trigger : null;
}

/** As Tisty takes it, with nothing else of the hook: a moment around no tool runs for any. */
export const settled = ({ event, tools, timeoutSeconds, agents }: Trigger): Trigger => ({
  event,
  tools: onTools(event) ? tools : "any",
  timeoutSeconds,
  agents,
});

export const sameTrigger = (one: Trigger, two: Trigger): boolean =>
  one.event === two.event &&
  one.tools === two.tools &&
  one.timeoutSeconds === two.timeoutSeconds &&
  [...one.agents].sort().join() === [...two.agents].sort().join();

/** The assistants to choose from; one the hook already names stays, so it can be taken off. */
export const toChooseFrom = (picked: readonly string[]): readonly string[] => [...new Set([...hookAgents, ...picked])];

const NAME = /^[a-z0-9_][a-z0-9._-]{0,59}$/;

export const hookNameFits = (stem: string): boolean => NAME.test(stem) && !stem.endsWith(".");
