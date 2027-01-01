import type { Answer, Outcome, ReviewLeaning } from "tisty-api";
import type { Waits } from "./mirrors.ts";

/** Which of the two stays: what the file says, or what Tisty has. */
export type Side = "file" | "tisty";

const LEANS: Record<Side, ReviewLeaning> = { file: "take", tisty: "leave" };

/** What to mark in the window, only when it is surely about that file. */
export const leaningFor = (side: Side, { isSure }: Waits): ReviewLeaning | undefined =>
  isSure ? LEANS[side] : undefined;

/** What was only left waiting is not done. */
export const ended = (answer: Outcome): Answer => (answer === "done" ? "done" : "declined");
