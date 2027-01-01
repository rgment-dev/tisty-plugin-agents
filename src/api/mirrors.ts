import type { Answer } from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";
import { type Mirrored, keptIn, NOT_KEPT, type Part, partsOf } from "../core/mirrors.ts";
import { pages } from "./docs.ts";

const OPENED_BY = ["mirror.out", "mirror.in", "mirror.obeyed"] as const;

/** What the mirrors of the plugin keep, or that none does. */
export async function keptByMirrors(has: (permission: string) => boolean): Promise<Mirrored> {
  if (!OPENED_BY.some(has)) return NOT_KEPT;
  try {
    const all = await pages((after) => call("mirror.list", after));
    return keptIn(all.flatMap(({ items }) => items));
  } catch (why) {
    if (why instanceof Refused && why.why === "denied") return NOT_KEPT;
    throw why;
  }
}

export interface Round {
  readonly answer: Answer;
  /** Whether something was left for the person to decide, which Tisty asks of nobody by itself. */
  readonly leaves?: boolean;
}

export async function runMirrors(): Promise<Round> {
  const { answer } = await call("mirror.run", {});
  return answer === "waiting" ? { answer: "done", leaves: true } : { answer };
}

/** The person paused it in Settings, and only there it goes on. */
export class PausedByThem extends Error {}

const DONE = { answer: "done" } as const;

async function pause(paused: boolean, part: Part & { readonly of?: { readonly doc: string } }) {
  const { answer } = await call("mirror.pause", { paused, ...part });
  return answer === "waiting";
}

/** Pauses what is kept for an assistant, or for all, or lets it go on. A place that Tisty has none of here is left out. */
export async function pauseMirrors(on: boolean, agent?: string): Promise<{ readonly answer: Answer }> {
  const parts = agent === undefined ? [{}] : partsOf(agent);
  let absent: unknown = null;
  let isDone = false;
  let isTheirs = false;
  for (const part of parts) {
    try {
      isTheirs = (await pause(!on, part)) || isTheirs;
      isDone = true;
    } catch (why) {
      if (!(why instanceof Refused) || why.why !== "missing") throw why;
      absent = why;
    }
  }
  if (isTheirs) throw new PausedByThem();
  if (!isDone && absent) throw absent;
  return DONE;
}

/** Leaves the file of a document in one place to its assistant, or has Tisty keep it again. */
export async function leaveToThem(doc: string, place: string, isLeft: boolean): Promise<{ readonly answer: Answer }> {
  if (await pause(isLeft, { place, of: { doc } })) throw new PausedByThem();
  return DONE;
}

/** Leaves one document out of this computer, with its files as they are, or lets it go on here. */
export async function pauseDoc(doc: string, here: boolean): Promise<{ readonly answer: Answer }> {
  if (await pause(!here, { of: { doc } })) throw new PausedByThem();
  return DONE;
}
