import type { AsideCard, PlaceCard } from "tisty-api";
import { scriptOf } from "./hook-command.ts";
import { hookFolders, type Looked, looksBeside, nameIn, speaks } from "./hook-found.ts";
import { type Hook, lineNamed, stepped, type Whole } from "./hook-links.ts";
import { whenOf } from "./hook-moments.ts";
import { commandsIn, type HookRun } from "./hook-runs.ts";
import type { Known, Seat } from "./hook-seats.ts";
import { folderOf } from "./skill-copies.ts";

/** How an entry of the person's own stands, for the same script a hook of Tisty runs. */
export type EntryState =
  /** Both run, and it may be taken out. */
  | "offer"
  /** The same, with a script that is not where it could be read. */
  | "unread"
  | "taken"
  /** Tisty took it out and no longer runs the script there. */
  | "left-out"
  | "twice"
  | "other-moment"
  | "script-changed"
  | "speaks"
  | "beside"
  /** It runs something else too. */
  | "shared";

/** What the person may do with one: give it back, or never again. */
export type EntryTurn = "take" | "return" | "forget";

export interface HookEntry {
  readonly agent: string;
  /** Its file, as it is shown. */
  readonly path: string;
  readonly state: EntryState;
  readonly of: { readonly place: string; readonly file: string };
  /** The list it is in, and all it says. */
  readonly at: string;
  readonly says: string;
  /** What gives it back, once it is out. */
  readonly aside: string | null;
}

/** A file an assistant reads its hooks from, with the person's own. */
export interface HookFile {
  readonly agent: string;
  readonly place: string;
  readonly file: string;
  readonly runs: readonly HookRun[];
}

/** One that runs a script called as the hook, where Tisty runs it too. */
export interface Double {
  readonly agent: string;
  readonly at: HookFile;
  readonly run: HookRun;
  readonly when: "same" | "twice" | "other";
}

const runsSo = (command: string, name: string, isWindows: boolean): boolean => {
  const script = scriptOf(command, isWindows);
  return typeof script !== "string" && nameIn(script) === name;
};

/** Whether the line of Tisty is in the file of that assistant. */
const sits = (hook: Hook, agent: string, { stands }: Seat, { own }: Known): boolean =>
  stands.some((one) => one.agent === agent && one.state === "there") || own?.get(lineNamed(hook.name, agent, null))?.state === "in-step";

/** The folders where Tisty runs a hook on this computer, for the entries of the person's own to be looked for. */
export const runFrom = (hook: Hook, seat: Seat, known: Known) =>
  seat.state === "registered" ? hookFolders(known.places).filter(({ agent }) => sits(hook, agent, seat, known)) : [];

/** What runs the script of a hook apart from Tisty, one for each file. */
export const doublesIn = ({ name, trigger }: Whole, files: readonly HookFile[], isWindows: boolean): readonly Double[] =>
  files.flatMap((at) => {
    const { agent } = at;
    const its = at.runs.filter(({ command }) => runsSo(command, name, isWindows));
    const same = its.filter((run) => {
      const when = whenOf(run);
      return when?.event === trigger.event && when.tools === trigger.tools;
    });
    const [run] = same.length > 0 ? same : its;
    if (!run) return [];
    return [{ agent, at, run, when: same.length > 1 ? "twice" : same.length > 0 ? "same" : "other" }];
  });

const plain = (text: string): string => text.replace(/\r\n?/g, "\n").trimEnd();

/** Null for one that only shares its name with the hook. */
function stateOf({ when, run }: Double, { script, trigger }: Whole, looked: Looked): EntryState | null {
  const text = looked !== null && typeof looked === "object" ? looked.text : null;
  const isSame = text !== null && plain(text) === plain(script);
  if (when === "other") return isSame ? "other-moment" : null;
  if (when === "twice") return "twice";
  if (text !== null && !isSame) return "script-changed";
  if (speaks(script, trigger.event)) return "speaks";
  if (looksBeside(script)) return "beside";
  if (!run.isAlone) return "shared";
  return text === null ? "unread" : "offer";
}

const pathOf = ({ place, file }: HookEntry["of"], places: readonly PlaceCard[]): string => {
  const card = places.find((one) => one.place === place);
  return card ? `${folderOf(card)}/${file}` : file;
};

/** An entry that runs besides Tisty, once its script was looked for. */
export function entryOf(one: Double, hook: Whole, looked: Looked, places: readonly PlaceCard[]): HookEntry | null {
  const state = stateOf(one, hook, looked);
  const { agent, at, run } = one;
  const of = { place: at.place, file: at.file };
  return state && { agent, path: pathOf(of, places), state, of, at: stepped(run.at), says: JSON.stringify(run.item), aside: null };
}

const itemIn = (says: string): unknown => {
  try {
    return JSON.parse(says);
  } catch {
    return null;
  }
};

/** The entries of a hook that were taken out of their files. */
export function entriesOut(cards: readonly AsideCard[], hook: Hook, seat: Seat, known: Known): readonly HookEntry[] {
  const { places, isWindows } = known;
  const agents = new Map(hookFolders(places).map(({ agent, place }) => [place, agent]));
  return cards.flatMap(({ aside, of, part, says }) => {
    const { place = "", file = "" } = of;
    const agent = agents.get(place);
    if (!agent || says === null || part.kind !== "item" || !commandsIn(itemIn(says)).some((one) => runsSo(one, hook.name, isWindows))) return [];
    const at = { place, file };
    return [{ agent, path: pathOf(at, places), state: sits(hook, agent, seat, known) ? "taken" : "left-out", of: at, at: part.at, says, aside }];
  });
}

/** The ones to offer back once Tisty no longer runs the script. */
export const asidesOf = (entries: readonly HookEntry[]): readonly string[] => entries.flatMap(({ aside }) => aside ?? []);

