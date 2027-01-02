import type { Compared, Rights } from "./card.ts";
import type { CardFile } from "./card-files.ts";
import type { Carried } from "./carried.ts";
import type { Waits } from "./mirrors.ts";

/** The files that changed alike, which one decision settles. */
export interface Version {
  readonly files: readonly CardFile[];
  /** Null until it is compared, and always when the person did not let it be. */
  readonly found: Compared | null;
  /** What the window where it is decided opens with, or null when Tisty has none for it. */
  readonly waits: Waits | null;
  readonly isGone: boolean;
}

// Two files are known to have changed alike only once all their lines are seen.
function alike({ path, state }: CardFile, { lines, unseen, cut, veiled }: Compared): string {
  const isWhole = unseen === null && !cut && veiled === 0;
  return JSON.stringify([state, isWhole ? lines : path]);
}

export function versionsOf(
  changed: readonly CardFile[],
  comparedOf: (path: string) => Compared | null,
): readonly Version[] {
  const all = changed.map((one) => ({ one, found: comparedOf(one.path) }));
  // What waits for nothing is not compared, so it keeps none of the others waiting.
  const isKnown = all.every(({ one, found }) => found || !one.waits);
  const together = new Map<string, Version>();
  for (const { one, found } of all) {
    const key = isKnown && found ? alike(one, found) : one.state;
    const known = together.get(key);
    const files = [...(known?.files ?? []), one];
    const waits = known?.waits ?? one.waits ?? null;
    together.set(key, { files, found: isKnown ? found : null, waits, isGone: one.state === "missing" });
  }
  return [...together.values()];
}

/** Which of the two the person may press on it. Tisty never writes the memory of an assistant, so it is not discarded. */
export const choicesOf = ({ waits, isGone }: Version, { kind }: Carried, { choose }: Rights) => ({
  approves: choose && waits !== null && !isGone,
  discards: choose && waits !== null && kind !== "memory",
});
