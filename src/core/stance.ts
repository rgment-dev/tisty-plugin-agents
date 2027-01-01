import type { PlaceCard } from "tisty-api";
import { assistantNamed, byRank } from "./assistants.ts";
import type { Held } from "./held.ts";
import { goesOn, isWhole, keepersIn, type Mirrored } from "./mirrors.ts";
import { written } from "./skill-copies.ts";

/** An assistant whose folder the person gave. */
export interface Assistant {
  readonly id: string;
  readonly name: string;
  /** Whether what is for it is written there. */
  readonly on: boolean;
}

/** What is made in AGENTS, and whether the files of the assistants are kept with it. */
export interface Stance extends Pick<Held, "folder" | "home"> {
  /** How many documents it holds. */
  readonly held: number;
  /** Whether the person ever had them kept. */
  readonly consented: boolean;
  readonly allOn: boolean;
  readonly agents: readonly Assistant[];
}

/** With `kept` null, Tisty could not tell: nothing is offered as if it were off. */
export const stanceOf = (
  { folder, home, docs }: Pick<Held, "folder" | "home" | "docs">,
  kept: Mirrored | null,
  places: readonly PlaceCard[],
): Stance => ({
  folder,
  home,
  held: docs.length,
  consented: kept?.isKept ?? true,
  allOn: !kept?.pauses?.some(isWhole),
  agents: [...keepersIn(written(places).keys())]
    .sort(byRank)
    .map((id) => ({ id, name: assistantNamed(id), on: !kept || goesOn(id, kept) })),
});
