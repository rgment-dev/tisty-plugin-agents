import { agentOf } from "./assistants.ts";
import { SECONDS_AT_MOST } from "./trigger.ts";

/** One of the person's own hooks, as the file of an assistant says it. */
export interface HookRun {
  readonly agent: string;
  /** Its moment, as that assistant calls it. */
  readonly moment: string;
  readonly matcher: string | null;
  readonly command: string;
  /** Null when it says none. */
  readonly seconds: number | null;
  /** The list of the file it is in, by its keys. */
  readonly at: readonly string[];
  /** The whole item of that list, and whether nothing else runs in it. */
  readonly item: unknown;
  readonly isAlone: boolean;
}

type Keyed = Readonly<Record<string, unknown>>;

const isKeyed = (value: unknown): value is Keyed => typeof value === "object" && value !== null && !Array.isArray(value);
const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const textIn = (value: Keyed, key: string): string | null => (typeof value[key] === "string" ? value[key] : null);

const COMMANDS = ["command", "exec", "bash", "powershell", "commandWindows"] as const;
const TISTY = /tisty.*(run-hook|run-script| hook )/is;
const OWN_ROOT = "tisty";

const quoted = (arg: string): string => (/\s/.test(arg) ? `"${arg}"` : arg);

/** What it runs, in one line. */
function commandOf(run: Keyed): string | null {
  const program = COMMANDS.map((one) => textIn(run, one)).find((one) => one !== null);
  if (program === undefined || program === null) return null;
  const args = listOf(run.args).filter((one) => typeof one === "string");
  return [program.trim(), ...args.map(quoted)].join(" ");
}

const IN_MILLISECONDS: readonly string[] = ["gemini-cli", "qwen"];

function secondsOf(agent: string, run: Keyed): number | null {
  const said = run[agent === "copilot" ? "timeoutSec" : "timeout"];
  if (typeof said !== "number" || !Number.isInteger(said) || said < 0) return null;
  const seconds = Math.ceil(said / (IN_MILLISECONDS.includes(agent) ? 1000 : 1));
  return Math.min(Math.max(seconds, 1), SECONDS_AT_MOST);
}

/** Where each keeps its moments: Antigravity under the name of each hook, Droid at the top, and the others in `hooks`. */
function holdersOf(agent: string, file: Keyed): readonly (readonly [at: readonly string[], holder: Keyed])[] {
  if (agent === "factory") return [[[], file]];
  const all = agent === "antigravity" ? Object.entries(file).filter(([key]) => !key.startsWith(OWN_ROOT)) : [["hooks", file.hooks] as const];
  return all.flatMap(([key, holder]) => (isKeyed(holder) ? [[[key], holder] as const] : []));
}

const runsOf = (item: Keyed): readonly Keyed[] => (Array.isArray(item.hooks) ? item.hooks : [item]).filter(isKeyed);

/** All that one item of a list of hooks runs, each in one line. */
export const commandsIn = (item: unknown): readonly string[] => (isKeyed(item) ? runsOf(item).flatMap((run) => commandOf(run) ?? []) : []);

/** The hooks a file of that assistant has of the person's own: none of Tisty's. */
export function runsIn(id: string, file: unknown): readonly HookRun[] {
  const agent = agentOf(id);
  if (!isKeyed(file)) return [];
  const inMoment = (at: readonly string[], moment: string, listed: unknown): readonly HookRun[] =>
    listOf(listed)
      .filter(isKeyed)
      .flatMap((item) => {
        const runs = runsOf(item);
        return runs.flatMap((run) => {
          const command = commandOf(run);
          if (command === null || TISTY.test(command)) return [];
          const seconds = secondsOf(agent, run);
          return [{ agent: id, moment, matcher: textIn(item, "matcher"), command, seconds, at: [...at, moment], item, isAlone: runs.length === 1 }];
        });
      });
  return holdersOf(agent, file).flatMap(([at, holder]) =>
    Object.entries(holder).flatMap(([moment, listed]) => inMoment(at, moment, listed)),
  );
}
