import type { AgentDoc, AgentPlace, AgentPlaceState } from "tisty-api";

const WORST_FIRST: readonly AgentPlaceState["kind"][] = [
  "both",
  "outside",
  "unproven",
  "held",
  "unled",
  "broken",
  "linked",
  "unreadable",
  "no-consent",
  "off",
  "empty",
  "pending",
  "synced",
];

/** How the file that stands worst stands, or null when none says anything. */
export const worstOf = (places: readonly AgentPlace[]): AgentPlaceState["kind"] | null =>
  WORST_FIRST.find((kind) => places.some((one) => one.state.kind === kind)) ?? null;

const TISTY_MEMORY = /(^|\/)tisty-memory(\.instructions)?\.md$/;

/** Tisty's own memory file for an assistant is written as a rule, and is a memory to whoever reads it. */
export const readsAsMemory = ({ kind, name }: Pick<AgentDoc, "kind" | "name">): boolean =>
  kind === "memory" || (kind === "rule" && TISTY_MEMORY.test(name));

const RULE_FOR_ALL = /^[a-z0-9-]{1,64}\.md$/;

export const isUnfitForAll = ({ kind, level, name }: AgentDoc): boolean =>
  kind === "rule" && level === "global" && !RULE_FOR_ALL.test(name);

export interface Pausable {
  readonly agent: string;
  readonly name: string;
  readonly isOff: boolean;
}

/** The assistants whose files can be paused or resumed from a document, once each: a pause is of all their files. */
export function pausable({ kind, folderOff, places }: AgentDoc): readonly Pausable[] {
  if (kind === "skill" || folderOff) return [];
  const all = new Map<string, Pausable>();
  for (const { agent, name, state } of places) {
    if (state.kind === "no-consent") continue;
    const isOff = state.kind === "off" || all.get(agent)?.isOff === true;
    all.set(agent, { agent, name, isOff });
  }
  return [...all.values()];
}

/** Each thing an assistant already had where the skill would go, once, though several of its files stand there. */
export function theirsOf(places: readonly AgentPlace[]): readonly AgentPlace[] {
  const units = new Map<string, AgentPlace>();
  for (const one of places) if (one.theirs && !units.has(one.theirs.unit)) units.set(one.theirs.unit, one);
  return [...units.values()];
}
