import type { FieldsRead, PlaceCard, ScriptCard } from "tisty-api";
import { type Hook, hookIn, isWhole, linkFor, printOf, scriptNamed, scriptOf, type Whole } from "../src/core/hook-links.ts";
import type { Known } from "../src/core/hook-seats.ts";
import type { OwnFile } from "../src/core/mirrors.ts";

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
