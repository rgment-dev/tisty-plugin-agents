import type { Activity } from "tisty-api";

const CHARS_PER_TOKEN = 4;

/** How much a skill was read to be put to use in the month. */
export interface SkillUse {
  readonly uses: number;
  readonly byAgent: number;
  readonly byPerson: number;
  /** When it last was, or the day of it. */
  readonly lastAt: string | null;
  /** The programs that may use it unseen. */
  readonly unseen: readonly string[];
}

/** Null when nobody could look at who reads it, which is not that nobody did. */
export function skillUseOf({ days, who, latest, unseen }: Activity): SkillUse | null {
  const known = days.filter((one) => one.reads !== null);
  if (known.length === 0) return null;
  const by = (kind: "agent" | "person") =>
    who.filter((one) => one.kind === kind).reduce((sum, { times }) => sum + times, 0);
  const day = known.findLast((one) => (one.reads ?? 0) > 0)?.day;
  return {
    uses: known.reduce((sum, one) => sum + (one.reads ?? 0), 0),
    byAgent: by("agent"),
    byPerson: by("person"),
    lastAt: latest.find((one) => one.kind === "read")?.at ?? (day ? `${day}T12:00` : null),
    unseen,
  };
}

/** Whether nobody used it, which cannot be said while some program may use it unseen. */
export function isUnused(activity: Activity | undefined): boolean {
  const use = activity && skillUseOf(activity);
  return use?.uses === 0 && use.unseen.length === 0;
}

/** About how many tokens those words take. */
export const tokensIn = (words: string): number =>
  Math.ceil([...words.trim()].length / CHARS_PER_TOKEN);
