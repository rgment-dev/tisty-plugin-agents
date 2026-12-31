import type { AgentKeep, AgentPlace, ReviewLeaning } from "tisty-api";
import { fileAt } from "./copies.ts";
import type { MirroredFile, Waits } from "./mirrors.ts";

export type Side = Exclude<AgentKeep, "copy">;

/** What the mirrors leave for the person to decide in that place of the document, or null when they leave nothing. */
export function waitsAt(at: AgentPlace, doc: string, files: readonly MirroredFile[]): Waits | null {
  const thing = fileAt(at, doc, files);
  if (!thing || !("file" in thing)) return null;
  const { place, file } = thing;
  const its = files.filter((one) => one.doc === doc && one.place === place && one.file === file);
  return its.find(({ waits }) => waits)?.waits ?? null;
}

// To leave the file to its assistant is neither side, so nothing is marked for it.
const LEANS: Partial<Record<Side, ReviewLeaning>> = { file: "take", tisty: "leave" };

/** What to mark in the window, only when it is surely about that file. */
export const leaningFor = (side: Side, { isSure }: Waits): ReviewLeaning | undefined =>
  isSure ? LEANS[side] : undefined;
