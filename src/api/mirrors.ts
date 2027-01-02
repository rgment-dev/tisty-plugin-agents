import type { Answer } from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";
import { watch } from "../../sdk/live.ts";
import { holding, type Mirrored, keptIn, NOT_KEPT, type Part, partsOf, unagreedIn, rivalsOf } from "../core/mirrors.ts";
import { ended } from "../core/settling.ts";
import { pages } from "./docs.ts";
import { openWaiting } from "./reviews.ts";

const OPENED_BY = ["mirror.out", "mirror.in", "mirror.obeyed"] as const;

type Has = (permission: string) => boolean;

/** Whether the person lets them be read. */
export const seesMirrors = (has: Has): boolean => OPENED_BY.some(has);

/** Tells when what they keep stands another way, until it can no longer be read. */
export async function hearMirrors(changed: () => void, over: () => void): Promise<void> {
  let isFirst = true;
  await watch("mirror.list", {}, (now) => {
    if (now === null) over();
    if (!isFirst) changed();
    isFirst = false;
  });
}

/** What the mirrors of the plugin keep, or that none does. */
export async function keptByMirrors(has: Has): Promise<Mirrored> {
  if (!seesMirrors(has)) return NOT_KEPT;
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
async function pauseDoc(doc: string, paused: boolean): Promise<void> {
  if (await pause(paused, { of: { doc } })) throw new PausedByThem();
}

/** As many documents as Tisty takes the files of in one question. */
const MOST_TAKEN = 50;

/** Takes the files of those documents away from this computer, which Tisty asks the person, and leaves them paused here. */
async function takeAway(docs: readonly string[], { files }: Mirrored): Promise<{ readonly answer: Answer }> {
  for (const mirror of new Set(files.filter((one) => docs.includes(one.doc)).map((one) => one.mirror))) {
    const its = docs.filter((doc) => files.some((one) => one.doc === doc && one.mirror === mirror));
    for (let at = 0; at < its.length; at += MOST_TAKEN) {
      const of = its.slice(at, at + MOST_TAKEN).map((doc) => ({ doc }));
      const { answer } = await call("mirror.drop", { mirror, of, remove: true });
      if (answer !== "done") return { answer: ended(answer) };
    }
  }
  return DONE;
}

/** Lets those documents go on here. Each part that stands still was paused by its own name, and only by it goes on. */
async function letGoOn(docs: readonly string[], { pauses }: Mirrored): Promise<void> {
  for (const { mirror, doc, place } of holding(docs, pauses ?? [])) {
    if (await pause(false, { mirror, ...(place !== null && { place }), of: { doc } })) throw new PausedByThem();
  }
}

/** Has a document go to its files on this computer: it waits for a first yes, gives way to another, or stands still. */
export async function applyHere(
  doc: string,
  skill: readonly string[] | null,
  kept: Mirrored,
  wholeOf: (rival: string) => readonly string[],
): Promise<{ readonly answer: Answer }> {
  const docs = skill ?? [doc];
  const waits = new Set(docs.flatMap((one) => unagreedIn(one, kept.files)?.waits ?? []));
  for (const one of waits) {
    const { answer } = await openWaiting(one);
    if (answer !== "done") return { answer };
  }
  if (waits.size > 0) return DONE;
  const rivals = new Set(docs.flatMap((one) => rivalsOf(one, kept.files)).flatMap(wholeOf));
  for (const rival of rivals) if (!docs.includes(rival)) await pauseDoc(rival, true);
  await (skill ? letGoOn(skill, kept) : pauseDoc(doc, false));
  return DONE;
}

/** Keeps a document out of this computer. A skill goes with all its documents, and with its files once it has them. */
export async function takeOutHere(
  doc: string,
  skill: readonly string[] | null,
  kept: Mirrored,
): Promise<{ readonly answer: Answer }> {
  const isWritten = kept.files.some((one) => skill?.includes(one.doc)) && !unagreedIn(doc, kept.files);
  if (skill && isWritten) return takeAway(skill, kept);
  for (const one of skill ?? [doc]) await pauseDoc(one, true);
  return DONE;
}
