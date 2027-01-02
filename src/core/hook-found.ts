import type { HookEvent, HookTools, PlaceCard } from "tisty-api";
import { hookAgents, hookPlaceOf } from "./assistants.ts";
import { leafOf } from "./carried.ts";
import { isHookNamed } from "./founded.ts";
import type { Row } from "./held.ts";
import { type NoScript, type ScriptAt, scriptOf } from "./hook-command.ts";
import { misfitOf, whenOf } from "./hook-moments.ts";
import type { HookRun } from "./hook-runs.ts";
import { hookPlaces, SYNCED_PLACES } from "./suggested.ts";
import { hookNameFits } from "./trigger.ts";

/** A file of the person's, as Tisty takes it: one they chose alone has no name in its place. */
export interface ScriptFile {
  readonly place: string;
  readonly file?: string;
}

/** Why a script that was found cannot be a hook. */
export type NotHook = "missing" | "too-big" | "not-text" | "secret" | "name-bad" | "name-taken";
export type HookUnfit = NoScript | NotHook | "moment" | "matcher" | "narrower";
/** What to tell the person before it is brought. */
export type HookWarning = "third-party" | "speaks" | "beside";

/** A hook the person has in the files of their assistants. */
export interface FoundHook {
  readonly key: string;
  readonly command: string;
  readonly agents: readonly string[];
  readonly timeoutSeconds: number;
  readonly unfit: HookUnfit | null;
  readonly matcher: string | null;
  /** What its matcher could be changed to. */
  readonly fits: readonly string[];
  /** What it runs and when, or null when that is no script Tisty could run. */
  readonly runs: { readonly event: HookEvent; readonly tools: HookTools; readonly script: ScriptAt } | null;
  /** Its words, once read. With none and nothing against it, the person is still to say where it is. */
  readonly text: string | null;
  readonly warns: readonly HookWarning[];
}

/** The file the person chose is not the one that hook runs, which is called so. */
export class OtherScript extends Error {}

/** What came of looking for a script: its words and whether it is in a repository, why it is no use, or null when it is in no folder given. */
export type Looked = { readonly text: string; readonly isCloned: boolean } | NotHook | null;

/** How long Claude Code waits for one that says nothing. */
const UNTIMED_SECONDS = 60;

/** What it is brought as. A file system may not tell one case from another, and the name of a hook has one alone. */
export const nameIn = ({ path }: ScriptAt): string => leafOf(path).toLowerCase();

const THIRD_PARTY = /(^|\/)(plugins|node_modules|extensions|marketplaces)(\/|$)/i;
const SPEAKS = /decision|permission|hookspecificoutput|systemmessage|additionalcontext|"continue"|'continue'/i;
/** At the start and on what the person writes, an assistant takes all that is printed. */
const PRINTS = /echo |write-output|write-host|print\(|console\.log|printf /i;
const BESIDE = /\$0|BASH_SOURCE|dirname|PSScriptRoot|__file__|__dirname|import\.meta\.url|^\s*(source|\.) /m;

/** Whether it seems to tell its assistant something by what it prints. */
export const speaks = (text: string, event: HookEvent): boolean =>
  SPEAKS.test(text) || ((event === "start" || event === "prompt") && PRINTS.test(text));
export const looksBeside = (text: string): boolean => BESIDE.test(text);

const warnsOf = (text: string, isCloned: boolean, { event, script }: NonNullable<FoundHook["runs"]>): readonly HookWarning[] => [
  ...(isCloned || THIRD_PARTY.test(script.path) ? (["third-party"] as const) : []),
  ...(speaks(text, event) ? (["speaks"] as const) : []),
  ...(looksBeside(text) ? (["beside"] as const) : []),
];

/** What a hook of the person's would be, before its script is looked for. */
function readAs(run: HookRun, isWindows: boolean): FoundHook {
  const { agent, moment, command, seconds } = run;
  const found = {
    ...{ command, agents: [agent], timeoutSeconds: seconds ?? UNTIMED_SECONDS, text: null, warns: [] },
    ...{ key: `${agent}|${moment}|${command}`, matcher: null, fits: [], runs: null },
  };
  const script = scriptOf(command, isWindows);
  if (typeof script === "string") return { ...found, unfit: script };
  const when = whenOf(run);
  if (when) return { ...found, key: `${script.path}|${when.event}|${when.tools}`, runs: { ...when, script }, unfit: null };
  const misfit = misfitOf(run);
  return misfit ? { ...found, ...{ matcher: misfit.matcher, fits: misfit.fits, unfit: misfit.why } } : { ...found, unfit: "moment" };
}

/** Each hook once, for all the assistants that run that script at that moment. */
export function foundIn(runs: readonly HookRun[], isWindows: boolean): readonly FoundHook[] {
  const all = new Map<string, FoundHook>();
  for (const run of runs) {
    const one = readAs(run, isWindows);
    const held = all.get(one.key);
    const agents = [...new Set([...(held?.agents ?? []), ...one.agents])];
    all.set(one.key, { ...(held ?? one), agents, timeoutSeconds: Math.max(held?.timeoutSeconds ?? 0, one.timeoutSeconds) });
  }
  return [...all.values()];
}

/** That hook with what came of looking for its script. */
export function withScript(one: FoundHook, looked: Looked, rows: readonly Row[]): FoundHook {
  if (!one.runs || looked === null) return one;
  if (typeof looked === "string") return { ...one, unfit: looked };
  const name = nameIn(one.runs.script);
  if (!hookNameFits(name.slice(0, name.lastIndexOf(".")))) return { ...one, unfit: "name-bad" };
  if (isHookNamed(name, rows)) return { ...one, unfit: "name-taken" };
  return { ...one, text: looked.text, warns: warnsOf(looked.text, looked.isCloned, one.runs) };
}

const isOpen = ({ distro, state, uses }: PlaceCard): boolean => distro === null && state === "ready" && uses.includes("read");

/** The folders the person lets be read where those assistants keep their hooks, each with its assistant. */
export const hookFolders = (places: readonly PlaceCard[]): readonly { readonly agent: string; readonly place: string }[] =>
  hookAgents.flatMap((agent) =>
    places.filter((one) => isOpen(one) && (one.suggested ?? one.place) === hookPlaceOf(agent)).map(({ place }) => ({ agent, place })),
  );

/** The assistants whose hooks are not seen, for want of their folder. */
export function unseenIn(places: readonly PlaceCard[]): readonly string[] {
  const seen = new Set(hookFolders(places).map(({ agent }) => agent));
  return hookAgents.filter((one) => !seen.has(one));
}

const MOVED = /\{env:\w+\|((?:\{home\}|[^{}])*)\}/;
const HOME = "{home}/";

/** Where a folder is from the person's own, unless a variable took it elsewhere: it is not called then as it is suggested. */
function homeOf({ place, suggested, title }: PlaceCard, isWindows: boolean): string | null {
  const at = [...SYNCED_PLACES, ...hookPlaces(isWindows)].find((one) => one.place === (suggested ?? place))?.at;
  const usual = at?.replace(MOVED, "$1").slice(HOME.length);
  return usual && leafOf(usual) === title ? usual : null;
}

/** That script in a folder the person lets be read, or null when it is in none. */
export function scriptIn({ path, isFromHome }: ScriptAt, places: readonly PlaceCard[], isWindows: boolean): Required<ScriptFile> | null {
  if (!isFromHome || path.split("/").some((one) => one === ".." || one === "." || one === "")) return null;
  const within = places.filter(isOpen).flatMap((one) => {
    const home = homeOf(one, isWindows);
    return home !== null && path.toLowerCase().startsWith(`${home.toLowerCase()}/`) ? [{ place: one.place, home }] : [];
  });
  const [deepest] = within.sort((one, two) => two.home.length - one.home.length);
  return deepest ? { place: deepest.place, file: path.slice(deepest.home.length + 1) } : null;
}
