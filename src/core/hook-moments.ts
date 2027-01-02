import type { HookEvent, HookTools } from "tisty-api";
import { agentOf } from "./assistants.ts";
import { hookPut } from "./hook-programs.ts";
import { onTools } from "./hook-rules.ts";
import type { HookRun } from "./hook-runs.ts";
import { HOOK_EVENTS, HOOK_TOOLS, SECONDS } from "./trigger.ts";

/** When a hook runs, as Tisty says it. */
export interface When {
  readonly event: HookEvent;
  readonly tools: HookTools;
}

interface Moment extends When {
  readonly moment: string;
  readonly matcher: string | null;
}

const EVERY: readonly string[] = ["", "*", ".*"];

/** The words that pick the tools, or null when they pick them all. */
const matcherOf = (said: unknown): string | null => {
  const words = typeof said === "string" ? said.trim() : "";
  return EVERY.includes(words) ? null : words;
};

const NO_SCRIPT = { script: "", isWindows: false };

/** Every moment that assistant has a name for, with the matcher of each kind of tool. */
const momentsOf = (agent: string): readonly Moment[] =>
  HOOK_EVENTS.flatMap((event) =>
    HOOK_TOOLS.filter((tools) => onTools(event) || tools === "any").flatMap((tools) => {
      const put = hookPut(agent, { name: "", event, tools, timeoutSeconds: SECONDS }, NO_SCRIPT);
      const moment = put?.at.at(-1);
      return put && moment ? [{ event, tools, moment, matcher: matcherOf(put.item.matcher) }] : [];
    }),
  );

/**
 * The tools a matcher names, when it is only a list of names: `^A$`, `^(A|B)$`, and `A|B` for Claude, which takes bare
 * names as they are where the others take them as a part of one. `^A|B$` is not one: it starts with A or ends with B.
 */
function namesIn(agent: string, said: string): ReadonlySet<string> | null {
  const [starts, ends] = [said.startsWith("^"), said.endsWith("$")];
  if (starts !== ends || (!starts && agentOf(agent) !== "claude-code")) return null;
  const bare = starts ? said.slice(1, -1) : said;
  const inner = /^\((.*)\)$/s.exec(bare)?.[1];
  if (starts && inner === undefined && bare.includes("|")) return null;
  const names = (inner ?? bare).split("|");
  return names.every((one) => /^[A-Za-z0-9_]+$/.test(one)) ? new Set(names) : null;
}

const holds = (all: ReadonlySet<string>, some: ReadonlySet<string>): boolean => [...some].every((one) => all.has(one));

function areSame(agent: string, one: string | null, two: string | null): boolean {
  if (one === two) return true;
  const [names, others] = [one, two].map((said) => said !== null && namesIn(agent, said));
  return !!names && !!others && names.size === others.size && holds(names, others);
}

/** When it runs, or null when Tisty has no such moment or writes no such matcher there. */
export const whenOf = ({ agent, moment, matcher }: HookRun): When | null => {
  const its = momentsOf(agent).find((one) => one.moment === moment && areSame(agent, matcherOf(matcher), one.matcher));
  return its ? { event: its.event, tools: its.tools } : null;
};

/** Why one at a moment Tisty has is not brought: its matcher, and what it could be changed to. */
export interface Misfit {
  readonly why: "matcher" | "narrower";
  readonly matcher: string;
  readonly fits: readonly string[];
}

/** Null when it is its moment that Tisty does not have. Cursor has one for each kind of tool, so there it always is. */
export function misfitOf({ agent, moment, matcher }: HookRun): Misfit | null {
  const said = matcherOf(matcher);
  const there = momentsOf(agent).filter((one) => one.moment === moment);
  if (agentOf(agent) === "cursor" || said === null || there.length === 0) return null;
  const fits = [...new Set(there.flatMap((one) => one.matcher ?? []))];
  const names = namesIn(agent, said);
  const wider = fits.find((one) => {
    const all = namesIn(agent, one);
    return names && all && names.size < all.size && holds(all, names);
  });
  return wider ? { why: "narrower", matcher: said, fits: [wider] } : { why: "matcher", matcher: said, fits };
}
