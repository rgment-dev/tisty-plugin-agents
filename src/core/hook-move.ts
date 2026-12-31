/** What the file of one program holds for a hook: how it was called before, how it is called now, or nothing. */
export type HookEntry = "before" | "now" | "none";

/** A hook approved by an earlier Tisty, on its way to be called as any script is. */
export interface HookMoving {
  /** The programs the person wants it in. */
  readonly wanted: readonly string[];
  readonly entries: Readonly<Record<string, HookEntry>>;
  readonly isApprovedBefore: boolean;
  readonly isApprovedNow: boolean;
}

export type HookStep =
  | { readonly does: "approve" }
  /** In one write of its file: what was there goes as the other comes. */
  | { readonly does: "swap"; readonly program: string; readonly to: "now" | "none" }
  /** Only the yes: the entry the person had before it stays with the hook, which goes on. */
  | { readonly does: "forget-before" };

const entryOf = ({ entries }: HookMoving, program: string): HookEntry => entries[program] ?? "none";

/**
 * All that is left to do, in order, from wherever it was cut. The earlier yes goes last and only once no program calls
 * by it, so at every point each program has one entry and it runs.
 */
export function stepsLeft(hook: HookMoving): readonly HookStep[] {
  const { wanted, entries, isApprovedBefore, isApprovedNow } = hook;
  if (!isApprovedNow && !isApprovedBefore) return [];
  const comes = wanted.filter((program) => entryOf(hook, program) !== "now");
  const goes = Object.keys(entries).filter(
    (program) => !wanted.includes(program) && entryOf(hook, program) !== "none",
  );
  return [
    ...(isApprovedNow ? [] : [{ does: "approve" } as const]),
    ...comes.map((program) => ({ does: "swap", program, to: "now" }) as const),
    ...goes.map((program) => ({ does: "swap", program, to: "none" }) as const),
    ...(isApprovedBefore ? [{ does: "forget-before" } as const] : []),
  ];
}
