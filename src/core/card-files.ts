import type { PlaceCard } from "tisty-api";
import { assistantNamed } from "./assistants.ts";
import { type Carried, weightOf } from "./carried.ts";
import { topOf } from "./links.ts";
import { isPart, keeperOf, type Mirrored, type MirroredFile } from "./mirrors.ts";
import { folderOf, readersIn, written } from "./skill-copies.ts";

/** A file of an assistant that the document of the card goes to. */
export interface CardFile extends MirroredFile {
  /** The assistant it is turned off with. */
  readonly agent: string;
  readonly name: string;
  readonly readers: readonly string[];
  /** Where it is, as it is shown: the page is never told the folder of a place. */
  readonly path: string;
  /** The folder the skill it is of is in, or the file. */
  readonly folder: string;
  /** What is taken as one: the folder of its skill, or the file. */
  readonly unit: string;
  /** How much it weighs, where it is known to say what the document says. */
  readonly bytes: number | null;
  /** Whether the person left it to its assistant. */
  readonly isLeft: boolean;
  /** Whether everything of its assistant stands still. */
  readonly isStopped: boolean;
}

const SHARED = "agents";

/** The files the mirrors keep of the document, each as the card shows it. */
export function filesIn(
  id: string,
  { kind, name, flags }: Pick<Carried, "kind" | "name" | "flags">,
  body: string | null,
  { files, pauses }: Mirrored,
  places: readonly PlaceCard[],
): readonly CardFile[] {
  const here = written(places);
  const all = new Map(places.map((one) => [one.place, one]));
  const isLeftIn = (place: string) => pauses?.some((one) => one.doc === id && one.place === place) === true;
  const shown = new Map<string, CardFile>();
  for (const one of files) {
    const { mirror, place, file, state } = one;
    if (one.doc !== id) continue;
    const card = all.get(place);
    const root = card ? folderOf(card) : place;
    const path = `${root}/${file}`;
    const agent = keeperOf(one);
    const readers = readersIn(place, here);
    const folder = kind === "skill" && path.endsWith(`/${name}`) ? path.slice(0, -name.length - 1) : path;
    shown.set(path, {
      ...one,
      agent,
      name: place === SHARED ? assistantNamed(agent) : (readers[0] ?? agent),
      readers,
      path,
      folder,
      unit: folder === path ? path : `${folder}/${name.split("/")[0]}`,
      bytes: state === "in-step" && body !== null ? weightOf(body, flags, topOf(mirror, place)) : null,
      isLeft: isLeftIn(place),
      isStopped: pauses?.some((pause) => isPart(agent, pause)) === true,
    });
  }
  return [...shown.values()];
}

/** Whether it says something else than what Tisty wrote in it, which is for the person to settle. */
export const isTouched = ({ state, isComing, isTheirs }: MirroredFile): boolean =>
  !isTheirs && (["changed-outside", "changed-both", "missing"].includes(state) || (state === "waiting" && isComing));

/** Whether an assistant had it before, and it is for the person to say which of the two stays. */
export const isContendedBy = ({ state, isTheirs, isLeft }: CardFile): boolean =>
  isLeft || (isTheirs && ["changed-outside", "waiting"].includes(state));
