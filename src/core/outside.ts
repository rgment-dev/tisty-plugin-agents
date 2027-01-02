import type { AgentDoc, AgentPlace } from "tisty-api";
import type { Compared, Rights } from "./card.ts";
import type { Waits } from "./mirrors.ts";

/** Why the change of a file cannot come into its document. */
export type Barred = "gone" | "together";

/** The files that changed alike, which one decision settles. */
export interface Version {
  readonly places: readonly AgentPlace[];
  /** Null until it is compared, and always when the person did not let it be. */
  readonly found: Compared | null;
  readonly barred: Barred | null;
  /** What the window where it is decided opens with, or null when Tisty has none for it. */
  readonly waits: Waits | null;
  readonly isGone: boolean;
}

const isGone = ({ state }: AgentPlace) => state.kind === "outside" && state.gone;

function barredBy(one: AgentPlace): Barred | null {
  const { state, shared } = one;
  if (isGone(one)) return "gone";
  if (state.kind === "unproven") return null;
  const isAlone = state.kind === "both" ? shared === 1 : state.kind === "outside" && state.mine;
  return isAlone ? null : "together";
}

// Two files are known to have changed alike only once all their lines are seen.
function alike({ path, state, shared }: AgentPlace, { lines, unseen, cut, veiled }: Compared): string {
  const isWhole = unseen === null && !cut && veiled === 0;
  return JSON.stringify([state, shared, isWhole ? lines : path]);
}

export function versionsOf(
  changed: readonly AgentPlace[],
  comparedOf: (path: string) => Compared | null,
  waitsOf: (path: string) => Waits | null,
): readonly Version[] {
  const all = changed.map((one) => ({ one, found: comparedOf(one.path) }));
  const together = new Map<string, Version>();
  for (const { one, found } of all) {
    const isKnown = all.every((each) => each.found);
    const key = isKnown && found ? alike(one, found) : JSON.stringify([one.state, one.shared]);
    const known = together.get(key);
    const places = [...(known?.places ?? []), one];
    const waits = known?.waits ?? waitsOf(one.path);
    together.set(key, { places, found: isKnown ? found : null, barred: barredBy(one), waits, isGone: isGone(one) });
  }
  return [...together.values()];
}

/** Which of the two the person may press on it. Tisty never writes the memory of an assistant, so it is not discarded. */
export const choicesOf = ({ barred, waits }: Version, { kind }: AgentDoc, { choose }: Rights) => ({
  approves: choose && waits !== null && barred === null,
  discards: choose && waits !== null && kind !== "memory",
});
