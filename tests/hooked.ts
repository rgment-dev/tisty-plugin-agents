import type { FieldsRead, HookLook, MirrorCard, PlaceCard, ScriptCard, Thing } from "tisty-api";
import type { Answers } from "../sdk/simulated.mjs";
import { type Hook, hookIn, isWhole, linkFor, printOf, scriptNamed, scriptOf, type Whole } from "../src/core/hook-links.ts";
import type { Known } from "../src/core/hook-seats.ts";
import type { OwnFile } from "../src/core/mirrors.ts";
import { hookLook } from "./samples.ts";

export const DISTRO = { id: "ubuntu", name: "Ubuntu" };

export const headed = (over: FieldsRead = {}): FieldsRead => ({
  "hook-event": "before-tool",
  "hook-tools": "shell",
  "hook-timeout": "10",
  "hook-agents": ["claude-code", "cursor"],
  ...over,
});

export const fenced = (script: string): string => (script === "" ? "" : `\`\`\`\n${script}\`\`\`\n`);

export const hookSaid = (over: FieldsRead = {}, script = "exit 0\n", name = "guard.sh"): Hook =>
  hookIn("2026-4", { name: `global/hook/${name}`, flags: [] }, { body: fenced(script), fields: headed(over) });

export const wholeSaid = (...given: Parameters<typeof hookSaid>): Whole => {
  const hook = hookSaid(...given);
  if (!isWhole(hook)) throw new Error("the hook of a test says all it takes");
  return hook;
};

export const runnable = (suggested: string, over: Partial<PlaceCard> = {}): PlaceCard => ({
  place: suggested,
  kind: "folder",
  title: `.${suggested}`,
  state: "ready",
  uses: ["out", "runnable"],
  distro: null,
  once: false,
  suggested,
  ...over,
});

const callOf = (script: string, line: string): ScriptCard["lines"][number] => ({
  args: ["script", `agents:${script}:${line}`],
  line,
  program: "tisty",
  written: { sh: `tisty script agents:${script}:${line}` } as ScriptCard["lines"][number]["written"],
});

export const cardOf = (hook: Whole, over: Partial<ScriptCard> = {}, distro: string | null = null): ScriptCard => {
  const { name, seconds, of, lines } = scriptOf(hook, distro);
  return {
    at: "2026-07-22T12:00:00.000Z",
    lines: (lines ?? []).map(({ line }) => callOf(name, line)),
    of: of ?? null,
    place: null,
    script: name,
    seconds: seconds ?? null,
    state: "ready",
    where: "caller",
    ...over,
  };
};

export const NOTHING: Known = {
  scripts: new Map(),
  approved: new Map(),
  own: new Map(),
  places: [runnable("claude"), runnable("cursor")],
  distros: [],
  droid: new Map(),
  isWindows: false,
};

/** As it stands once the person registered it here or in a distro. */
export function registered(hook: Whole, distro: string | null = null, known = NOTHING, states: Partial<OwnFile> = {}): Known {
  const script = scriptNamed(hook.name, distro);
  const links = hook.trigger.agents.flatMap((agent) => linkFor(hook, agent, distro, known));
  const file: OwnFile = { state: "in-step", said: "", ...states };
  return {
    ...known,
    scripts: new Map([...known.scripts, [script, cardOf(hook, {}, distro)]]),
    approved: new Map([[hook.doc, { ...known.approved.get(hook.doc), [script]: printOf(hook, distro) }]]),
    own: new Map([...(known.own ?? []), ...links.map(({ key }) => [key, file] as const)]),
  };
}

const DISTRO_FOLDERS = ["claude", "codex"].map((name) => runnable(name, { place: `ubuntu-${name}`, distro: DISTRO.name }));

/** The folders a person gave for the hooks of this computer, and of its distro. */
export const GIVEN: Known = { ...NOTHING, places: ["claude", "codex", "cursor"].map((one) => runnable(one)) };
export const WITH_DISTRO: Known = { ...GIVEN, distros: [DISTRO], places: [...GIVEN.places, ...DISTRO_FOLDERS] };

/** A hook as the simulated Tisty holds it: what its document says, and what this computer knows of it. */
export interface HookWorld {
  readonly name: string;
  readonly fields: FieldsRead;
  readonly script: string;
  readonly known: Known | ((hook: Whole) => Known);
  readonly look: HookLook;
}

export const hookWorld = (over: Partial<HookWorld> = {}): HookWorld => ({
  name: "guard.sh",
  fields: headed({ "hook-agents": ["claude-code", "codex"] }),
  script: "exit 0\n",
  known: GIVEN,
  look: hookLook(),
  ...over,
});

/** One the person registered here. */
export const registeredWorld = (over: Partial<HookWorld> = {}): HookWorld =>
  hookWorld({ known: (hook) => registered(hook, null, GIVEN), ...over });

/** One that was registered and whose document says something else since. */
export const changedWorld = (over: Partial<HookWorld> = {}): HookWorld =>
  hookWorld({ known: (hook) => registered({ ...hook, script: "exit 1\n" }, null, GIVEN), ...over });

export const knownOf = ({ name, fields, script, known }: HookWorld, doc: string): Known => {
  const hook = hookIn(doc, { name: `global/hook/${name}`, flags: [] }, { body: fenced(script), fields });
  if (typeof known !== "function") return known;
  return isWhole(hook) ? known(hook) : GIVEN;
};

const ownCard = ([mirror, { state, said, waits }]: readonly [string, OwnFile]) =>
  ({
    mirror,
    way: "out",
    said: "",
    may: [],
    review: null,
    of: { own: mirror },
    state,
    paused: [],
    ends: [
      {
        to: { place: "claude", file: "settings.json" },
        part: null,
        state,
        said,
        review: waits?.review ?? null,
        why: null,
        against: null,
        rivals: [],
        changedAt: null,
        stopped: null,
      },
    ],
  }) as unknown as MirrorCard;

/** What this computer tells of those hooks, each by its document. */
export const hooksTold = (all: Readonly<Record<string, HookWorld>>) => {
  const known = Object.entries(all).map(([doc, one]) => knownOf(one, doc));
  const places = new Map(known.flatMap((one) => one.places).map((one) => [one.place, one]));
  return {
    places: [...places.values()],
    mirrors: known.flatMap(({ own }) => [...(own ?? [])].map(ownCard)),
    answers: {
      "processes.list": { items: known.flatMap(({ scripts }) => [...scripts.values()]), next: null },
      "platform.listWsl": { items: (known[0]?.distros ?? []).map((one) => ({ ...one, running: true })), next: null },
      "store.getAll": ({ key }) => ({
        items: known.flatMap(({ approved }) =>
          key === "hook-approved" ? [...approved].map(([doc, value]) => ({ key, of: { doc } as Thing, synced: false, value })) : [],
        ),
        next: null,
      }),
    } satisfies Answers,
  };
};
