import type { AgentBackup, AgentPlace, Thing, VersionCard } from "tisty-api";
import { isIn, type MirroredFile } from "./mirrors.ts";

/** One copy Tisty keeps of a file outside, as the calls for any file take it. */
export interface FileCopy {
  readonly of: Thing;
  /** Its number in the calls of the assistants, or null where they have none of it. */
  readonly was: number | null;
}

/** The copies of each file by its path, and in it by the number the card shows them with. */
export type FileCopies = ReadonlyMap<string, ReadonlyMap<number, FileCopy>>;

// Two of its folders hold the same skills under the same assistant.
const ENDS_IN: Readonly<Record<string, string>> = {
  "antigravity-skills": "config",
  "antigravity-own": "antigravity",
};

const holds = ({ agent, path }: AgentPlace, { mirror, place, file }: MirroredFile): boolean => {
  if (!isIn(agent, { mirror, place }) || !path.endsWith(`/${file}`)) return false;
  const root = path.slice(0, -file.length - 1);
  return !(place in ENDS_IN) || root.endsWith(`/${ENDS_IN[place]}`);
};

/** The file a place of the document is, as the mirrors name it, or null unless it can only be one. */
export function fileAt(at: AgentPlace, doc: string, files: readonly MirroredFile[]): Thing | null {
  const all = new Map(
    files
      .filter((one) => one.doc === doc && holds(at, one))
      .map(({ place, file }) => [`${place}/${file}`, { place, file }]),
  );
  const [only] = all.values();
  return all.size === 1 ? only : null;
}

const sameTime = (one: string | null, two: string): boolean =>
  one !== null && Date.parse(one) === Date.parse(two);

/** The place with the copies told of its file, latest first. With none told, those of the assistants stay. */
export function withCopies(
  at: AgentPlace,
  told: readonly VersionCard[],
): { readonly at: AgentPlace; readonly copies: ReadonlyMap<number, FileCopy> } {
  if (told.length === 0) return { at, copies: new Map() };
  const all = told.map((one, i) => {
    const same = at.copies.filter(({ bytes, savedAt }) => bytes === one.bytes && sameTime(savedAt, one.at));
    const was = same.length === 1 ? same[0] : null;
    // Nothing else says yet which one is kept for good.
    const shown: AgentBackup = {
      copy: told.length - i,
      bytes: one.bytes,
      pinned: was?.pinned ?? false,
      savedAt: one.at || null,
    };
    return { shown, copy: { of: one.of, was: was?.copy ?? null } };
  });
  return {
    at: { ...at, copies: all.map(({ shown }) => shown) },
    copies: new Map(all.map(({ shown, copy }) => [shown.copy, copy])),
  };
}
