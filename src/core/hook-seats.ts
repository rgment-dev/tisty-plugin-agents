import type { PlaceCard, ScriptCard } from "tisty-api";
import { agentOf, hookAgentNamed } from "./assistants.ts";
import { type DroidFiles, isDroid, type Override, overrideIn } from "./droid-hooks.ts";
import { folderOf } from "./skill-copies.ts";
import {
  type Distro,
  type Hook,
  folderFor,
  hasMoment,
  isWhole,
  type Link,
  lineNamed,
  linkFor,
  mirrorsOf,
  momentOf,
  printOf,
  scriptNamed,
  type Whole,
} from "./hook-links.ts";
import type { OwnFile, Waits } from "./mirrors.ts";

/** What the plugin keeps of what the person approved of the scripts of a hook, by their name. */
export type Approved = Readonly<Record<string, string>>;

/** What Tisty and the plugin know of every hook on this computer. */
export interface Known {
  readonly scripts: ReadonlyMap<string, ScriptCard>;
  /** What the person approved of each script, by its document and its name. */
  readonly approved: ReadonlyMap<string, Approved>;
  /** Null when the files of the assistants cannot be looked at. */
  readonly own: ReadonlyMap<string, OwnFile> | null;
  readonly places: readonly PlaceCard[];
  readonly distros: readonly Distro[];
  /** By each folder of Droid, null for one that could not be read. */
  readonly droid: ReadonlyMap<string, DroidFiles | null>;
  readonly isWindows: boolean;
}

export type SeatState =
  /** What its document says runs there. */
  | "registered"
  /** What the person approved runs, and its document says something newer. */
  | "changed"
  | "waiting"
  /** They paused it, so nothing of it runs. */
  | "paused"
  /** What was approved is no longer as it was. */
  | "broken"
  | "no-program"
  /** Its document does not say what it runs, or when. */
  | "unfit"
  | "misread"
  /** Its document is in the trash. */
  | "away"
  | "distro-missing";

/** How a hook stands in an assistant. */
export interface Stand {
  readonly agent: string;
  readonly name: string;
  readonly state: "there" | "missing" | "no-moment" | "no-folder" | "told" | "override";
  /** What Tisty says of its file. */
  readonly said: string;
  readonly path: string | null;
  readonly waits?: Waits;
  readonly override?: Override;
}

/** A hook on this computer or in one of its distros. */
export interface Seat {
  readonly distro: Distro | null;
  readonly script: string;
  readonly state: SeatState;
  readonly stands: readonly Stand[];
  /** What in the files of the assistants calls it. */
  readonly mirrors: readonly string[];
  /** The ones of assistants it no longer says. */
  readonly left: readonly string[];
  /** Whether there is something of it to take out. */
  readonly isIn: boolean;
}

const NEVER_RUNS = ["away", "distro-missing", "paused", "no-program"] as const;

// What was approved before this plugin kept what it was goes by all that is told of it.
const isOlder = (hook: Whole, card: ScriptCard, distro: string | null, print: string | undefined, changedAt: string | null) => {
  if (print !== undefined) return print !== printOf(hook, distro);
  const { agents, timeoutSeconds } = hook.trigger;
  const lines = new Set(card.lines.map(({ line }) => line));
  const wanted = new Set(agents.map(agentOf));
  const isSame = card.seconds === timeoutSeconds && lines.size === wanted.size && [...wanted].every((one) => lines.has(one));
  return !isSame || (changedAt !== null && card.at !== null && Date.parse(card.at) < Date.parse(changedAt));
};

function stateOf(
  hook: Hook,
  card: ScriptCard | undefined,
  { distro, print, changedAt }: { distro: string | null; print: string | undefined; changedAt: string | null },
): SeatState {
  const rests = NEVER_RUNS.find((one) => one === card?.state);
  if (rests && rests !== "no-program") return rests;
  if (!isWhole(hook)) return "unfit";
  if (!card) return hook.misread === null ? "waiting" : "misread";
  if (card.state === "changed" || card.state === "unreadable") return "broken";
  if (isOlder(hook, card, distro, print, changedAt)) return "changed";
  return rests ?? "registered";
}

const MISSING = ["missing", "to-write"];

type Around = Pick<Known, "places" | "isWindows" | "droid">;

/** What of the person's own that hook would leave without effect there. */
function overrideOf(hook: Whole, agent: string, distro: string | null, { places, droid }: Around): Override | null {
  const moment = isDroid(agent) ? momentOf(hook, agent) : undefined;
  const card = moment === undefined ? undefined : folderFor(agent, distro, places);
  return card && moment !== undefined ? overrideIn(droid.get(card.place) ?? null, moment) : null;
}

/** All that goes to the files of its assistants, but where it would take away some of the person's own. */
export const linksOf = (hook: Whole, distro: string | null, around: Around): readonly Link[] =>
  hook.trigger.agents.flatMap((agent) => (overrideOf(hook, agent, distro, around) ? [] : linkFor(hook, agent, distro, around)));

function standOf(hook: Whole, agent: string, distro: string | null, known: Known, isBefore: boolean): Stand {
  const { own, places } = known;
  const about = { agent, name: hookAgentNamed(agent), said: "", path: null };
  if (!hasMoment(hook, agent)) return { ...about, state: "no-moment" };
  const override = overrideOf(hook, agent, distro, known);
  if (override && override.why !== "unread") return { ...about, state: "override", override };
  if (own === null || isBefore) return { ...about, state: "there" };
  const file = own.get(lineNamed(hook.name, agent, distro));
  const card = folderFor(agent, distro, places);
  const path = card ? `${folderOf(card)}/${linkFor(hook, agent, distro, known).at(-1)?.mirror.to?.[0]?.path ?? ""}` : null;
  if (override && file?.state !== "in-step") return { ...about, path, state: "override", override };
  if (!file) return { ...about, path, state: card ? "missing" : "no-folder" };
  const { state, said, waits } = file;
  // It cannot be told without reading that file, which registering one does not ask for.
  if (state === "in-step" || state === "unknown") return { ...about, path, state: "there" };
  if (MISSING.includes(state) && !waits) return { ...about, path, state: "missing" };
  return { ...about, path, said, state: "told", ...(waits && { waits }) };
}

const IN_DISTRO = /^wsl\.([a-z0-9_-]+)\./;

/** The distros that are no longer here and still keep its script. */
const goneWith = ({ doc }: Hook, { scripts, distros }: Known): readonly Distro[] => {
  const here = new Set(distros.map(({ name }) => name.toLowerCase()));
  const named = [...scripts.values()].flatMap(({ of, script }) => (of?.doc === doc ? (IN_DISTRO.exec(script)?.[1] ?? []) : []));
  return named.filter((name) => !here.has(name)).map((name) => ({ id: name, name }));
};

/** Where a hook is, this computer first. */
export function seatsOf(hook: Hook, known: Known, changedAt: string | null): readonly Seat[] {
  const { scripts, approved, own } = known;
  return [null, ...known.distros, ...goneWith(hook, known)].map((distro) => {
    const named = distro?.name ?? null;
    const script = scriptNamed(hook.name, named);
    const card = scripts.get(script);
    const print = approved.get(hook.doc)?.[script];
    const mirrors = mirrorsOf(script, own?.keys() ?? []);
    // Approved before the plugin kept its line, which Tisty keeps where it was.
    const isBefore = card !== undefined && print === undefined && mirrors.length === 0;
    const agents = isWhole(hook) ? hook.trigger.agents : [];
    return {
      distro,
      script,
      state: stateOf(hook, card, { distro: named, print, changedAt }),
      stands: isWhole(hook) ? agents.map((agent) => standOf(hook, agent, named, known, isBefore)) : [],
      mirrors,
      left: mirrors.filter((one) => isWhole(hook) && !agents.some((agent) => lineNamed(hook.name, agent, named) === one)),
      isIn: card !== undefined || mirrors.length > 0,
    };
  });
}

/** Whether it runs there, as it is now or as it was. */
export const runs = ({ state }: Pick<Seat, "state">): boolean => state === "registered" || state === "changed";

const isAbsent = ({ state }: Stand): boolean => state === "no-moment" || state === "no-folder";

/** Whether no assistant of a hook has it there, for none can or the person gave no folder of theirs. */
export const runsNowhere = ({ stands }: Seat): boolean => stands.every(isAbsent);

/** Where a registered hook does not run as registered: the assistants that could, or all of them if none can. */
export const missedBy = (seat: Seat): readonly Stand[] => {
  if (!runs(seat)) return [];
  if (runsNowhere(seat)) return seat.stands;
  return seat.stands.filter((one) => one.state !== "there" && !isAbsent(one));
};

/** What keeps one from going where it was never put, for the person to know before they ask for it. */
export const keptOutOf = ({ state, stands }: Seat): readonly Stand[] =>
  state === "waiting" ? stands.filter(({ override }) => override && override.why !== "unread") : [];

const ASKS: readonly SeatState[] = ["waiting", "changed", "broken", "no-program"];

/** Whether registering it may still mend something. */
export const asks = (seat: Seat): boolean => ASKS.includes(seat.state) || missedBy(seat).length > 0 || (runs(seat) && seat.left.length > 0);

/** Whether an assistant of it has no folder the person gave. */
export const lacksFolder = ({ state, stands }: Seat): boolean =>
  state === "registered" && stands.some((one) => one.state === "no-folder");
