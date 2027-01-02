import type { Answer, AsideCard } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import { scriptOf } from "../core/hook-command.ts";
import { doublesIn, type EntryTurn, entriesOut, entryOf, type HookEntry, runFrom } from "../core/hook-entries.ts";
import { scriptIn } from "../core/hook-found.ts";
import { type Hook, isWhole, type Whole } from "../core/hook-links.ts";
import type { HookRun } from "../core/hook-runs.ts";
import type { Known, Seat } from "../core/hook-seats.ts";
import { ended } from "../core/settling.ts";
import type { Has } from "./activity.ts";
import { hookFilesIn, lookAt } from "./found-hooks.ts";

async function asides(): Promise<readonly AsideCard[]> {
  const found: AsideCard[] = [];
  let after: string | null = null;
  do {
    const read: Awaited<ReturnType<typeof call<"files.listAside">>> = await call("files.listAside", after === null ? {} : { after });
    found.push(...read.items);
    after = read.next;
  } while (after !== null);
  return found;
}

const scriptAt = ({ command }: HookRun, { places, isWindows }: Known) => {
  const script = scriptOf(command, isWindows);
  return typeof script === "string" ? null : scriptIn(script, places, isWindows);
};

async function doublesOf(hook: Whole, seat: Seat, known: Known): Promise<readonly HookEntry[]> {
  const files = await Promise.all(
    runFrom(hook, seat, known).map(async ({ agent, place }) =>
      (await hookFilesIn(agent, place)).map((one) => ({ agent, place, ...one })),
    ),
  );
  const read = doublesIn(hook, files.flat(), known.isWindows).map(async (one) => {
    const at = scriptAt(one.run, known);
    return entryOf(one, hook, at && (await lookAt(at)), known.places) ?? [];
  });
  return (await Promise.all(read)).flat();
}

/** The entries of the person's own for the script of a hook on this computer: the ones that run too, and the ones taken out. */
export async function entriesOf(hook: Hook, seat: Seat, known: Known, has: Has): Promise<readonly HookEntry[]> {
  if (!["files.read", "mirror.runnable"].every(has)) return [];
  const [out, inThem] = await Promise.all([asides(), isWhole(hook) ? doublesOf(hook, seat, known) : []]);
  return [...inThem, ...entriesOut(out, hook, seat, known)];
}

// One item of a list inside an item of another list has no name in the API, so only one that stands alone is taken.
/** Takes one out of its file, kept whole for it to be given back. */
const takeOut = ({ of, at, says }: HookEntry) => call("files.setAside", { of, part: { at, kind: "item" }, says });

/** Settles one of them, as the person says in the window Tisty opens. */
export async function settleEntry(one: HookEntry, what: EntryTurn): Promise<{ readonly answer: Answer }> {
  const { aside } = one;
  if (what === "take") return { answer: ended((await takeOut(one)).answer) };
  if (aside === null) throw new Error("it was never taken out");
  const { answer } = await call(what === "return" ? "files.putBack" : "files.forgetAside", { aside });
  return { answer: ended(answer) };
}
