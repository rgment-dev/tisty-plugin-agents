import type { HookAgent, HookEvent, HookTools } from "tisty-api";
import { hookAgentNamed } from "./assistants.ts";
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

export const triggerFits = ({ agents, timeoutSeconds }: Trigger): boolean =>
  agents.length > 0 &&
  Number.isInteger(timeoutSeconds) &&
  timeoutSeconds >= 1 &&
  timeoutSeconds <= SECONDS_AT_MOST;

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

/** The assistants to choose from; one the hook already names and Tisty no longer finds stays, so it can be taken off. */
export function toChooseFrom(
  known: readonly HookAgent[],
  picked: readonly string[],
): readonly HookAgent[] {
  const gone = picked.filter((id) => !known.some((one) => one.id === id));
  return [...known, ...gone.map((id) => ({ id, name: hookAgentNamed(id), connected: false }))];
}

const NAME = /^[a-z0-9_][a-z0-9._-]{0,59}$/;

export const hookNameFits = (stem: string): boolean => NAME.test(stem) && !stem.endsWith(".");
