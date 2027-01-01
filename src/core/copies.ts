import type { VersionCard } from "tisty-api";

/** The copies Tisty keeps of each file, by its path and latest first: null where they could not be read, and none where no mirror keeps it. */
export type FileCopies = ReadonlyMap<string, readonly VersionCard[] | null>;
