import type { MirrorState } from "tisty-api";
import { type CardFile, isContendedBy, isTouched } from "./card-files.ts";
import type { Carried } from "./carried.ts";

const WORST_FIRST: readonly MirrorState[] = [
  "changed-both",
  "changed-outside",
  "missing",
  "waiting",
  "shared",
  "behind",
  "cannot",
  "no-place",
  "unapproved",
  "unplaced",
  "unknown",
  "paused",
  "blank",
  "to-write",
  "in-step",
];

/** How a file stands for the person: one that its assistant had waits for them, and one that is to come in changed there. */
export function standOf(one: CardFile): MirrorState {
  if (one.isTheirs && isContendedBy(one)) return "waiting";
  return one.state === "waiting" && isTouched(one) ? "changed-outside" : one.state;
}

/** How the file that stands worst stands, or null when none says anything. */
export function worstOf(files: readonly CardFile[]): MirrorState | null {
  const all = new Set(files.map(standOf));
  return WORST_FIRST.find((state) => all.has(state)) ?? null;
}

const TISTY_MEMORY = /(^|\/)tisty-memory(\.instructions)?\.md$/;

/** Tisty's own memory file for an assistant is written as a rule, and is a memory to whoever reads it. */
export const readsAsMemory = ({ kind, name }: Pick<Carried, "kind" | "name">): boolean =>
  kind === "memory" || (kind === "rule" && TISTY_MEMORY.test(name));

const RULE_FOR_ALL = /^[a-z0-9-]{1,64}\.md$/;

export const isUnfitForAll = ({ kind, level, name }: Carried): boolean =>
  kind === "rule" && level === "global" && !RULE_FOR_ALL.test(name);

const NOT_ALLOWED: readonly MirrorState[] = ["unplaced", "unapproved", "unknown"];

/** Whether the person has yet to let Tisty do it. */
export const isNotAllowed = ({ state }: CardFile): boolean => NOT_ALLOWED.includes(state);

/** Whether a rule for all goes there only as text: it has a header of its own, where Tisty would put another. */
export const isFronted = ({ state }: CardFile, { kind, level, own }: Carried): boolean =>
  state === "cannot" && kind === "rule" && level === "global" && (own.raw !== null || own.about !== null || own.fields.length > 0);

/** Whether only what Tisty says of it tells why it does not go on. */
export const standsStill = (one: CardFile, doc: Carried): boolean =>
  !isContendedBy(one) &&
  (["behind", "no-place", "unapproved", "unknown"].includes(one.state) ||
    (one.state === "cannot" && !isFronted(one, doc)));

export interface Pausable {
  readonly agent: string;
  readonly name: string;
  readonly isOff: boolean;
}

/** The assistants whose files can be paused or resumed from a document, once each: a pause is of all their files. */
export function pausable({ kind }: Carried, files: readonly CardFile[]): readonly Pausable[] {
  if (kind === "skill") return [];
  const all = new Map<string, Pausable>();
  for (const one of files) {
    const { agent, name, isStopped } = one;
    if (isNotAllowed(one)) continue;
    const isOff = isStopped || all.get(agent)?.isOff === true;
    all.set(agent, { agent, name, isOff });
  }
  return [...all.values()];
}

/** Each thing an assistant already had where the document would go, once, though several of its files stand there. */
export function theirsOf(files: readonly CardFile[]): readonly CardFile[] {
  const units = new Map<string, CardFile>();
  for (const one of files) if (isContendedBy(one) && !units.has(one.unit)) units.set(one.unit, one);
  return [...units.values()];
}
