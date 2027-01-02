import type { MadeBy } from "tisty-api";

/** The proposal the words of a document came from. */
export interface Came {
  readonly at: string;
  /** Who made it, or null when Tisty does not say. */
  readonly via: string | null;
}

/** Null for words of the person's own, and where Tisty does not tell whose they are. */
export const cameFrom = (by: MadeBy | null, at: string | null): Came | null =>
  by && at !== null && (by.kind === "agent" || by.kind === "plugin") ? { at, via: by.name } : null;
