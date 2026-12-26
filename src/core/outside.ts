import type { AgentDoc, AgentPlace } from "tisty-api";
import type { Compared, Rights } from "./card.ts";
import { reachesOthers } from "./places.ts";

/** Why the change of a file cannot come into its document. What may hold a secret says it where its lines would be. */
export type Barred = "gone" | "unproven" | "together" | "long" | "secret";

/** The files that changed alike, which one decision settles. */
export interface Version {
  readonly places: readonly AgentPlace[];
  /** Null until it is compared, and always when the person did not let it be. */
  readonly found: Compared | null;
  readonly barred: Barred | null;
  readonly isGone: boolean;
}

const isGone = ({ state }: AgentPlace) => state.kind === "outside" && state.gone;

function barredBy(doc: AgentDoc, one: AgentPlace, found: Compared | null): Barred | null {
  const { state, shared } = one;
  if (isGone(one)) return "gone";
  if (state.kind === "unproven") return "unproven";
  if (state.kind === "both" ? shared !== 1 : !state.mine) return "together";
  if (found?.isSecret) return "secret";
  return found?.cut && reachesOthers(doc) ? "long" : null;
}

// Two files are known to have changed alike only once all their lines are seen.
function alike({ path, state, shared }: AgentPlace, found: Compared): string {
  const seen = found.unseen || found.cut ? path : (found.whole ?? found.lines);
  return JSON.stringify([state, shared, state.kind === "outside" && state.gone ? null : seen]);
}

export function versionsOf(
  doc: AgentDoc,
  changed: readonly AgentPlace[],
  comparedOf: (path: string) => Compared | null,
): readonly Version[] {
  const all = changed.map((one) => ({ one, found: comparedOf(one.path) }));
  const together = new Map<string, Version>();
  for (const { one, found } of all) {
    const isKnown = all.every((each) => each.found);
    const key = isKnown && found ? alike(one, found) : JSON.stringify([one.state, one.shared]);
    const places = [...(together.get(key)?.places ?? []), one];
    const barred = barredBy(doc, one, found);
    together.set(key, { places, found: isKnown ? found : null, barred, isGone: isGone(one) });
  }
  return [...together.values()];
}

/** Which of the two the person may press on it. Tisty never writes the memory of an assistant, so it is not discarded. */
export const choicesOf = ({ barred }: Version, doc: AgentDoc, rights: Rights) => ({
  approves: rights.choose && barred === null,
  discards: rights.choose && doc.kind !== "memory",
});
