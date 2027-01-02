import type { MirrorAsked, PlaceCard, PlaceUse, ScriptAsked, Suggest, WslDistro } from "tisty-api";
import { agentOf, hookAgents, hookPlaceOf } from "./assistants.ts";
import { type Carried, leafOf } from "./carried.ts";
import { hashOf } from "./hash.ts";
import { linesOf } from "./hook-answers.ts";
import { type HookItem, hookPut } from "./hook-programs.ts";
import { misreadAs, scriptIn } from "./hook-script.ts";
import { inName } from "./links.ts";
import { hookPlaces, SYNCED_PLACES } from "./suggested.ts";
import { type Trigger, triggerIn } from "./trigger.ts";

export type Distro = Pick<WslDistro, "id" | "name">;

/** What the document of a hook says. */
export interface Hook {
  readonly doc: string;
  /** The file it is, and what its script is called. */
  readonly name: string;
  /** Null when its header does not tell when it runs. */
  readonly trigger: Trigger | null;
  /** Null when its document is not one script alone. */
  readonly script: string | null;
  /** The encoding its script says it is in, when Python could not read it in the one it is written in. */
  readonly misread: string | null;
}

/** A hook whose document says all it takes to run. */
export type Whole = Hook & { readonly trigger: Trigger; readonly script: string };

export function hookIn(
  doc: string,
  carried: Pick<Carried, "name" | "flags">,
  { body, fields }: { readonly body: string; readonly fields: Parameters<typeof triggerIn>[0] },
): Hook {
  const name = leafOf(carried.name);
  const script = scriptIn(body, carried);
  return { doc, name, trigger: triggerIn(fields), script, misread: script === null ? null : misreadAs(name, script) };
}

const SCRIPT = /^[a-z0-9_][a-z0-9._-]{0,60}\.(ps1|sh|py|js)$/;

export const isWhole = (hook: Hook): hook is Whole =>
  hook.trigger !== null && hook.script !== null && SCRIPT.test(hook.name);

const LONGEST = 64;
/** As much of the end of a name as fits after what tells it from another. */
const TAIL = 43;
const PLAIN = /^[a-z0-9_-]+$/;

/** What its script is called here or in a distro, where the same hook is another script. */
export function scriptNamed(name: string, distro: string | null): string {
  if (distro === null) return name;
  const whole = `wsl.${distro.toLowerCase()}.${name}`;
  return PLAIN.test(distro.toLowerCase()) && whole.length <= LONGEST ? whole : `wsl.${hashOf(whole)}.${name.slice(-TAIL)}`;
}

const HOOK = "-hook-";

const mirrorNamed = (agent: string, script: string): string => {
  const whole = `${inName(agent)}${HOOK}${inName(script)}`;
  return whole.length <= LONGEST ? whole : `${inName(agent)}${HOOK}${hashOf(script)}`;
};

const isOfHooks = (agent: string): boolean => hookAgents.includes(agent) || agent.startsWith(inName("copilot@"));

/** The mirrors that put the line of that script in some file, among those. */
export const mirrorsOf = (script: string, names: Iterable<string>): readonly string[] =>
  [...names].filter((one) =>
    [inName(script), hashOf(script)].some(
      (said) => one.endsWith(HOOK + said) && isOfHooks(one.slice(0, -(HOOK + said).length)),
    ),
  );

/** The file each program reads its hooks from, in its folder. */
export const HOOK_FILES: Readonly<Record<string, string>> = {
  "claude-code": "settings.json",
  codex: "hooks.json",
  cursor: "hooks.json",
  copilot: "hooks/tisty.json",
  antigravity: "hooks.json",
  "gemini-cli": "settings.json",
  qwen: "settings.json",
  factory: "hooks.json",
  devin: "config.json",
};

const OTHER_HOMES: readonly string[] = ["copilot-other", "copilot-other-low"];

/** What the folder of that assistant is suggested as. */
const suggestedFor = (agent: string): readonly string[] => (agent.includes("@") ? OTHER_HOMES : [hookPlaceOf(agent)]);

/** What tells a folder of Copilot from its usual one, as a hook names it. */
const homeOf = (title: string): string => title.toLowerCase().replace(/^\.?copilot[-_]/, "").replace(/[_. ]/g, "-");

const USES: readonly PlaceUse[] = ["out", "runnable"];

/** The folder the person gave for the hooks of that assistant, here or in a distro. */
export function folderFor(agent: string, distro: string | null, places: readonly PlaceCard[]): PlaceCard | undefined {
  const names = suggestedFor(agent);
  return places.find(
    (one) =>
      names.includes(one.suggested ?? one.place) &&
      one.distro === distro &&
      (!agent.includes("@") || homeOf(one.title) === agent.split("@")[1]) &&
      one.state === "ready" &&
      USES.every((use) => one.uses.includes(use)),
  );
}

/** The folders of those assistants, as they are suggested. */
export function suggestedTo(agents: readonly string[], isWindows: boolean): readonly Suggest[] {
  const names = agents.flatMap(suggestedFor);
  return [...SYNCED_PLACES, ...hookPlaces(isWindows)].filter(({ place }) => names.includes(place));
}

/** What to have the person give for those assistants. */
export const foldersAsked = (agents: readonly string[], isWindows: boolean, reads = false) =>
  ({ kind: "folder", uses: reads ? [...USES, "read" as const] : USES, suggest: suggestedTo(agents, isWindows) }) as const;

/** What the plugin keeps of its own, and the mirror that puts it in a file. */
export interface Link {
  readonly key: string;
  readonly item: HookItem | number;
  readonly mirror: MirrorAsked;
}

/** The way to a list of a file, as Tisty takes it. */
export const stepped = (steps: readonly string[]): string =>
  steps.map((one) => (one.includes(".") ? JSON.stringify(one) : one)).join(".");

const linkOf = (key: string, item: Link["item"], to: NonNullable<MirrorAsked["to"]>[number]): Link => ({
  key,
  item,
  mirror: { mirror: key, from: { things: [{ own: key }] }, way: "out", to: [to] },
});

const VERSION = 1;

/** What goes to the file of that assistant for it to run the hook: nothing where it has no such moment or no folder. */
export function linkFor(
  { name, trigger }: Whole,
  agent: string,
  distro: string | null,
  { places, isWindows }: { readonly places: readonly PlaceCard[]; readonly isWindows: boolean },
): readonly Link[] {
  const card = folderFor(agent, distro, places);
  const script = scriptNamed(name, distro);
  const put = hookPut(agent, { name, ...trigger }, { script, isWindows: isWindows && distro === null });
  if (!card || !put) return [];
  const { place } = card;
  const path = HOOK_FILES[agentOf(agent)];
  const line = linkOf(mirrorNamed(agent, script), put.item, {
    place,
    path,
    part: { kind: "item", at: stepped(put.at) },
    calls: put.calls,
  });
  if (!put.version) return [line];
  return [linkOf(`hooks-version-${inName(place)}`, VERSION, { place, path, part: { kind: "key", at: "version" } }), line];
}

/** The name its line is kept by. */
export const lineNamed = (name: string, agent: string, distro: string | null): string =>
  mirrorNamed(agent, scriptNamed(name, distro));

/** What that assistant calls the moment of a hook. */
export const momentOf = ({ name, trigger }: Whole, agent: string): string | undefined =>
  hookPut(agent, { name, ...trigger }, { script: name, isWindows: false })?.at.at(-1);

/** Whether that assistant has the moment and the tools of a hook. */
export const hasMoment = (hook: Whole, agent: string): boolean => momentOf(hook, agent) !== undefined;

/** The variables that load code and that the scripts of the person found before too. */
const KEEPS: readonly string[] = [
  "BASH_ENV",
  "ENV",
  "NODE_OPTIONS",
  "NODE_PATH",
  "PYTHONHOME",
  "PYTHONPATH",
  "PYTHONPYCACHEPREFIX",
  "PYTHONSTARTUP",
  "PYTHONUSERBASE",
];

/** The script as the person is asked for it. */
export const scriptOf = ({ doc, name, trigger, script }: Whole, distro: string | null): ScriptAsked => ({
  name: scriptNamed(name, distro),
  script,
  seconds: trigger.timeoutSeconds,
  of: { doc },
  where: "caller",
  keeps: KEEPS,
  lines: linesOf({ name, ...trigger }),
});

/** What tells the script they approved from another. */
export const printOf = (hook: Whole, distro: string | null): string => hashOf(JSON.stringify(scriptOf(hook, distro)));
