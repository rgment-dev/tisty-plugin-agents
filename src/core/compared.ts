import type { AgentLine, AgentSide, Difference, LineChange } from "tisty-api";

const SIDE: Record<LineChange, AgentSide> = { same: "same", added: "file", removed: "tisty" };

/** The lines as the card draws them: a run of them comes whole, and what is new goes on the side of the file. */
export const linesOf = (runs: readonly Difference[]): readonly AgentLine[] =>
  runs.flatMap(({ change, text }) =>
    text.split("\n").map((line) => ({ side: SIDE[change], text: line })),
  );
