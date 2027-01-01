import type { AgentWhom } from "tisty-api";
import { type CardFile, isTouched } from "./card-files.ts";

export const wroteOf = (files: readonly CardFile[]): string | null =>
  files
    .flatMap((one) => (one.changedAt ? [one.changedAt] : []))
    .sort((one, two) => Date.parse(two) - Date.parse(one))[0] ?? null;

export const readersOf = (files: readonly CardFile[]): string[] => [
  ...new Set(
    files
      .filter((one) => one.state !== "cannot")
      .flatMap((one) => (one.readers.length > 0 ? one.readers : [one.name])),
  ),
];

export const whomOf = (level: string): AgentWhom =>
  level === "global" || level === "claude" ? level : "shared";

const namesOf = (files: readonly CardFile[]): string =>
  [...new Set(files.map((one) => one.name))].join(", ");

/** The other copies an approved change is written to next, and the ones that changed outside too and so wait. */
export const reachOf = (files: readonly CardFile[], approved: readonly CardFile[]) => {
  const paths = new Set(approved.map((one) => one.path));
  const others = files.filter((one) => !paths.has(one.path));
  return {
    also: namesOf(others.filter(({ state }) => ["in-step", "to-write"].includes(state))),
    waits: namesOf(others.filter(isTouched)),
  };
};
