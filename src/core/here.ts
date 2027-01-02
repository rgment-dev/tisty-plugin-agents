import type { FolderCard } from "tisty-api";
import { type Carried, isKnown } from "./carried.ts";
import { type CardFile, isContendedBy } from "./card-files.ts";
import { mirrorOf, placesOf } from "./links.ts";
import { isWhole, type Mirrored } from "./mirrors.ts";

/** How a document stands on this computer, whatever each of its files says. */
export type Here =
  | "applied"
  | "waiting"
  | "declined"
  | "not-agreed"
  | "other-memory"
  | "other-computer"
  | "apart"
  | "contested"
  | "aside"
  | "newer";

/** Whose a document is: of all the computers, of this one or of another, by its name. */
export interface Whose {
  readonly of: "everyone" | "this" | "other";
  readonly name: string;
}

export const whoseOf = (folder: FolderCard | null, { isMarked }: Pick<Carried, "isMarked">): Whose => ({
  of: folder?.computer ?? (isMarked ? "this" : "everyone"),
  name: folder?.name ?? "",
});

/** Another document that goes to the same file. */
export interface Rival {
  readonly title: string;
  readonly whose: Whose;
}

/** Whether nothing goes to the assistants: the person stopped it all, or never let it start. */
export const isAllOff = ({ isKept, pauses }: Mirrored): boolean => !isKept || pauses?.some(isWhole) === true;

type Headed = Pick<Carried, "kind" | "level" | "address" | "isMarked">;

/** Whether its header names another computer than its folder, so that nothing of it is carried. */
function isApart({ address, isMarked }: Headed, files: readonly CardFile[], whose: Whose, kept: Mirrored): boolean {
  if (isMarked !== (whose.of === "this")) return true;
  // The header only tells that it is of one computer: which of them, whether its mirror takes it.
  const mirror = isMarked && files.length === 0 ? mirrorOf(address) : null;
  return (
    mirror !== null &&
    kept.mirrors.includes(mirror) &&
    placesOf(mirror).some((place) => !kept.unplaced.some((one) => one.mirror === mirror && one.place === place))
  );
}

export function hereOf(
  id: string,
  carried: Headed,
  files: readonly CardFile[],
  whose: Whose,
  kept: Mirrored,
): Here {
  if (!isKnown(carried)) return "newer";
  if (whose.of === "other") return carried.kind === "memory" ? "other-memory" : "other-computer";
  const its = kept.pauses?.filter(({ doc }) => doc === id) ?? [];
  // A skill is taken out with its files, which leaves each place of it paused on its own.
  const isOut = carried.kind === "skill" && files.length > 0 && files.every(({ isLeft }) => isLeft);
  const isStill = its.some(({ place }) => place === null) || isOut;
  if (isStill) return files.some(({ rivals }) => rivals) ? "aside" : "declined";
  if (isApart(carried, files, whose, kept)) return "apart";
  if (files.some(({ state }) => state === "shared")) return "contested";
  const asking = files.filter((one) => one.state === "waiting" && !one.isComing && !isContendedBy(one));
  if (asking.length === 0) return "applied";
  return asking.some(({ changedAt }) => changedAt !== null) ? "not-agreed" : "waiting";
}
