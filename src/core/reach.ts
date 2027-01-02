import type { PlaceCard } from "tisty-api";
import { assistantNamed } from "./assistants.ts";
import type { Carried } from "./carried.ts";
import { mirrorOf, placesOf } from "./links.ts";
import { readersIn, written } from "./skill-copies.ts";

/** Who does not get a document that is for several, of the assistants whose folder the person gave. */
export interface Reach {
  readonly missed: readonly string[];
  /** The ones of them a copy of it can be made for. */
  readonly copyTo: readonly string[];
  /** Whether one of them keeps its rules where only the person can paste them. */
  readonly isPasted: boolean;
  /** Those that stopped getting it until the person says again which folder is theirs. */
  readonly unasked: readonly string[];
  readonly absent: readonly string[];
}

const NOBODY: Reach = { missed: [], copyTo: [], isPasted: false, unasked: [], absent: [] };
const SHARED = "agents";
/** Each has one file of rules of its own, so a rule for all is a part of it. */
const RULED_ALONE = ["codex", "dsh"];
const PASTED = "cursor";
const ALSO_COPIED = "copilot";

const named = (all: readonly string[]): readonly string[] => [...new Set(all)];

function reachOfRule(here: ReadonlyMap<string, PlaceCard>): Reach {
  const copyTo = RULED_ALONE.filter((one) => here.has(one));
  const isPasted = here.has(PASTED);
  return {
    ...NOBODY,
    missed: [...copyTo, ...(isPasted ? [PASTED] : [])].map(assistantNamed),
    copyTo: [...copyTo, ...(here.has(ALSO_COPIED) ? [ALSO_COPIED] : [])],
    isPasted,
  };
}

export function reachIn({ kind, level, address }: Carried, places: readonly PlaceCard[]): Reach {
  const here = written(places);
  if (kind === "rule") return level === "global" ? reachOfRule(here) : NOBODY;
  const mirror = kind === "skill" ? mirrorOf(address) : null;
  if (!mirror) return NOBODY;
  const its = placesOf(mirror);
  const reached = its.flatMap((place) => (here.has(place) ? readersIn(place, here) : []));
  const stand = (...states: readonly PlaceCard["state"][]) =>
    named(
      places
        .filter(({ place, state }) => place !== SHARED && its.includes(place) && states.includes(state))
        .flatMap(({ place }) => readersIn(place, here)),
    );
  const given = [...here.keys()].filter((place) => place !== SHARED).flatMap((place) => readersIn(place, here));
  return {
    ...NOBODY,
    missed: named(given.filter((one) => !reached.includes(one))),
    unasked: stand("unset", "moved", "stopped"),
    absent: stand("missing"),
  };
}
