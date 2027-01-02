import type { Answer, MirrorAsked, PlaceCard, ScriptAsked } from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";
import { carriedIn } from "../core/carried.ts";
import { DROID, type DroidFiles, isDroid } from "../core/droid-hooks.ts";
import {
  type Distro,
  folderFor,
  foldersAsked,
  hasMoment,
  type Hook,
  hookIn,
  isWhole,
  type Link,
  mirrorsOf,
  printOf,
  scriptOf,
  type Whole,
} from "../core/hook-links.ts";
import { DECLINED as NOT_TRIED, nothingRuns, programsFor, sampleOf, type Tried } from "../core/hook-sample.ts";
import { type Approved, type Known, linksOf, runs, type Seat, seatsOf } from "../core/hook-seats.ts";
import type { Mirrored, Waits } from "../core/mirrors.ts";
import { ended } from "../core/settling.ts";
import type { Has } from "./activity.ts";
import { wordsIn } from "./docs.ts";
import { keptByMirrors } from "./mirrors.ts";
import { placesGiven } from "./places.ts";
import { openWaiting } from "./reviews.ts";
import { keep, keepOwn, keptUnder } from "./store.ts";

const APPROVED = "hook-approved";
const MOST_MIRRORS = 50;

type Ended = Promise<{ readonly answer: Answer }>;
const DONE = { answer: "done" } as const;
const DECLINED = { answer: "declined" } as const;

const approvedIn = (value: unknown): Approved =>
  Object.fromEntries(Object.entries(Object(value)).filter((one): one is [string, string] => typeof one[1] === "string"));

const approvedHere = async (has: Has): Promise<ReadonlyMap<string, Approved>> =>
  has("store.own") ? new Map([...(await keptUnder(APPROVED))].map(([doc, value]) => [doc, approvedIn(value)])) : new Map();

const distrosHere = async (has: Has): Promise<readonly Distro[]> =>
  has("platform.wsl") ? call("platform.listWsl", {}).then(({ items }) => items, () => []) : [];

/** What a file holds, null when it is not there. */
const dataIn = async (place: string, file: string): Promise<unknown> => {
  try {
    const { content } = await call("files.read", { of: { place, file }, form: "data" });
    return content.form === "data" ? content.value : undefined;
  } catch (why) {
    if (why instanceof Refused && why.why === "missing") return null;
    throw why;
  }
};

async function droidIn(place: string): Promise<DroidFiles | null> {
  try {
    const [hooks, old, settings] = await Promise.all(["hooks.json", "hooks/hooks.json", "settings.json"].map((one) => dataIn(place, one)));
    return { hooks, settings, isOld: old !== null };
  } catch {
    return null;
  }
}

const isOfDroid = ({ place, suggested }: PlaceCard): boolean => (suggested ?? place) === DROID;
const isRead = ({ uses }: PlaceCard): boolean => uses.includes("read");

/** What the person has of their own in each folder of Droid that may be read. */
const droidOf = async (has: Has, places: readonly PlaceCard[]): Promise<Known["droid"]> => {
  const read = has("files.read") ? places.filter((one) => isOfDroid(one) && isRead(one)) : [];
  return new Map(await Promise.all(read.map(async ({ place }) => [place, await droidIn(place)] as const)));
};

export const onWindows = (): boolean => navigator.userAgent.includes("Windows");

/** What is known of the hooks of this computer: one look for all of them. */
export async function hooksKnown(
  has: Has,
  kept: Mirrored | null,
  places: readonly PlaceCard[],
): Promise<Known> {
  const [scripts, approved, distros, droid] = await Promise.all([
    call("processes.list", {}).then(({ items }) => items),
    approvedHere(has),
    distrosHere(has),
    droidOf(has, places),
  ]);
  return {
    scripts: new Map(scripts.map((one) => [one.script, one])),
    approved,
    own: has("mirror.out") && kept ? kept.own : null,
    places,
    distros,
    droid,
    isWindows: onWindows(),
  };
}

/** What the document of a hook says now, and where it is. */
export async function seatedAs(doc: string, known: Known): Promise<{ readonly hook: Hook; readonly seats: readonly Seat[] } | null> {
  const said = await wordsIn(doc);
  const carried = carriedIn(said);
  const hook = carried && hookIn(doc, carried, said);
  return hook && { hook, seats: seatsOf(hook, known, said.changedAt) };
}

const keepApproved = (doc: string, approved: Approved | undefined, now: Approved) =>
  keep(APPROVED, doc, { ...approved, ...now });

/** Puts what is the plugin's own in their files, for as long as the person says yes. */
async function putIn(links: readonly Link[]): Ended {
  const all = [...new Map(links.map((one) => [one.key, one])).values()];
  await Promise.all(all.map(({ key, item }) => keepOwn(key, item)));
  const mirrors: readonly MirrorAsked[] = all.map(({ mirror }) => mirror);
  for (let from = 0; from < mirrors.length; from += MOST_MIRRORS) {
    const { answer } = await call("mirror.set", { mirrors: mirrors.slice(from, from + MOST_MIRRORS) });
    if (ended(answer) !== "done") return DECLINED;
  }
  return DONE;
}

/** Each asks the person, and their yes is what lets the next one ask. */
async function takeOut(mirrors: readonly string[]): Ended {
  for (const mirror of mirrors) {
    const { answer } = await call("mirror.drop", { mirror, remove: true });
    if (ended(answer) !== "done") return DECLINED;
  }
  return DONE;
}

const nameOf = ({ distro }: Seat): string | null => distro?.name ?? null;

/** Has the person choose in each file that says something else, with the line of Tisty marked. */
async function settleEach(waiting: readonly Waits[]): Ended {
  for (const waits of waiting) {
    const { answer } = await openWaiting(waits, "tisty");
    if (answer !== "done") return DECLINED;
  }
  return DONE;
}

/** Any folder of a distro, which only says which one it is. */
const placeIn = (distro: string, places: readonly PlaceCard[]): string | undefined =>
  places.find((one) => one.distro === distro)?.place;

/** The script as it is asked for. */
function askedFor(hook: Whole, distro: string | null, places: readonly PlaceCard[], used: string): ScriptAsked {
  const place = distro === null ? undefined : placeIn(distro, places);
  return { ...scriptOf(hook, distro), used, ...(place !== undefined && { place }) };
}

/** Whether the person has to give some folder before the hook goes anywhere, or says it mends by giving it. */
function foldersFor(hook: Whole, seat: Seat, places: readonly PlaceCard[], has: Has): readonly string[] {
  const able = hook.trigger.agents.filter((one) => hasMoment(hook, one));
  const lacking = able.filter((one) => {
    const card = folderFor(one, nameOf(seat), places);
    return !card || (isDroid(one) && has("files.read") && !isRead(card));
  });
  return lacking.length === able.length || seat.state === "registered" ? lacking : [];
}

// Tisty takes what asks the person only within a second of their click, and their yes counts as one.
/** Has the person give the folders it goes to, read the script, and say yes to the line that runs it in each file. */
export async function registerHook(hook: Whole, seat: Seat, known: Known, { has, used }: { readonly has: Has; readonly used: string }): Ended {
  const distro = nameOf(seat);
  const waiting = seat.state === "registered" ? seat.stands.flatMap(({ waits }) => waits ?? []) : [];
  if (waiting.length > 0) return settleEach(waiting);
  const lacking = foldersFor(hook, seat, known.places, has);
  let { places } = known;
  if (lacking.length > 0) {
    const { answer, items } = await call("places.ask", {
      ...foldersAsked(lacking, known.isWindows, has("files.read") && lacking.some(isDroid)),
      ...(distro !== null && { distros: true }),
    });
    if (answer !== "done") return DECLINED;
    const names = new Set(items.map(({ place }) => place));
    places = [...items, ...places.filter(({ place }) => !names.has(place))];
  }
  const droid = hook.trigger.agents.some(isDroid) ? await droidOf(has, places) : known.droid;
  const links = linksOf(hook, distro, { ...known, places, droid });
  if (links.length === 0) return DECLINED;
  if (seat.state !== "registered") {
    const { answer } = await call("processes.keep", { scripts: [askedFor(hook, distro, places, used)] });
    if (ended(answer) !== "done") return DECLINED;
    await keepApproved(hook.doc, known.approved.get(hook.doc), { [seat.script]: printOf(hook, distro) });
  }
  const { answer } = await putIn(links);
  return answer === "done" ? takeOut(seat.left) : DECLINED;
}

/** Whether nothing on this computer runs a script of that name, as far as the person lets it be told. */
export async function lacksProgram(name: string, has: Has): Promise<boolean> {
  const names = programsFor(name);
  if (!has("device.programs") || names.length === 0) return false;
  const { items } = await call("device.findPrograms", { names });
  return items.every(({ found }) => !found);
}

/** Runs it once, here or in a distro, with what its first assistant would tell it. */
export async function tryHook(hook: Whole, seat: Seat, { places, isWindows }: Known): Promise<Tried> {
  const distro = nameOf(seat);
  const { name, script, trigger } = hook;
  let place = distro === null ? undefined : placeIn(distro, places);
  if (distro !== null && place === undefined) {
    const { answer, items } = await call("places.ask", { ...foldersAsked(trigger.agents, isWindows), distros: true });
    place = placeIn(distro, items);
    if (answer !== "done" || place === undefined) return NOT_TRIED;
  }
  const asked = { name, script, ...sampleOf(trigger), timeoutMs: trigger.timeoutSeconds * 1000 };
  try {
    const ended = await call("processes.run", { ...asked, ...(place !== undefined && { place }) });
    return { ...ended, needs: null };
  } catch (why) {
    if (why instanceof Refused && why.why === "missing") return nothingRuns(name);
    throw why;
  }
}

/**
 * Takes the line that runs it out of each file, and then what the person approved: a line never stays with nothing to
 * run. On this computer it then offers back the entries of their own it took the place of, and a no leaves them out.
 */
export async function takeOutHook({ distro, script }: Seat, { scripts, own }: Known, asides: readonly string[], has: Has): Ended {
  const lines = own ?? (await keptByMirrors(has)).own;
  const { answer } = await takeOut(mirrorsOf(script, lines.keys()));
  if (answer !== "done") return DECLINED;
  if (scripts.has(script)) await call("processes.drop", { script });
  for (const aside of distro ? [] : asides) {
    const given = await call("files.putBack", { aside });
    if (ended(given.answer) !== "done") break;
  }
  return DONE;
}

/**
 * Asks at once for what a hook that was running says now, in every place it ran. It was their yes to its words that
 * brought this, so a no here only leaves it waiting, with the one before still running.
 */
export async function approveAgain(
  { hook: before, seats }: { readonly hook: Hook; readonly seats: readonly Seat[] },
  has: Has,
  usedSaid: (hook: Whole) => string,
): Promise<void> {
  const ran = seats.filter((one) => runs(one));
  if (ran.length === 0) return;
  const { doc } = before;
  const [kept, places] = await Promise.all([keptByMirrors(has), placesGiven()]);
  const known = await hooksKnown(has, kept, places);
  const said = await seatedAs(doc, known);
  const hook = said?.hook;
  if (!hook || !isWhole(hook) || (isWhole(before) && printOf(before, null) === printOf(hook, null))) return;
  const now = said.seats.filter((one) => one.state === "changed" && ran.some(({ script }) => script === one.script));
  if (now.length === 0) return;
  const scripts = now.map((seat) => askedFor(hook, nameOf(seat), places, usedSaid(hook)));
  const { answer } = await call("processes.keep", { scripts });
  if (ended(answer) !== "done") return;
  const prints = now.map((seat) => [seat.script, printOf(hook, nameOf(seat))] as const);
  await keepApproved(doc, known.approved.get(doc), Object.fromEntries(prints));
  const links = now.flatMap((seat) => linksOf(hook, nameOf(seat), known));
  if (links.length > 0) await putIn(links);
}
