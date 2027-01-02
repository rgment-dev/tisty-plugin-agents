import type { Answer, MirrorAsked, PlaceCard, ScriptAsked } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import { carriedIn } from "../core/carried.ts";
import {
  type Distro,
  folderFor,
  foldersAsked,
  hasMoment,
  type Hook,
  hookIn,
  isWhole,
  type Link,
  linkFor,
  printOf,
  scriptOf,
  type Whole,
} from "../core/hook-links.ts";
import { type Approved, type Known, runs, type Seat, seatsOf } from "../core/hook-seats.ts";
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

/** What is known of the hooks of this computer: one look for all of them. */
export async function hooksKnown(
  has: Has,
  kept: Mirrored,
  places: readonly PlaceCard[],
): Promise<Known> {
  const [scripts, approved, distros] = await Promise.all([
    call("processes.list", {}).then(({ items }) => items),
    approvedHere(has),
    distrosHere(has),
  ]);
  return {
    scripts: new Map(scripts.map((one) => [one.script, one])),
    approved,
    own: has("mirror.out") ? kept.own : null,
    places,
    distros,
    isWindows: navigator.userAgent.includes("Windows"),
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

/** The script as it is asked for: in a distro, by any folder of it, which only says which one it is. */
function askedFor(hook: Whole, distro: string | null, places: readonly PlaceCard[], used: string): ScriptAsked {
  const place = distro === null ? undefined : places.find((one) => one.distro === distro)?.place;
  return { ...scriptOf(hook, distro), used, ...(place !== undefined && { place }) };
}

/** Whether the person has to give some folder before the hook goes anywhere, or says it mends by giving it. */
function foldersFor(hook: Whole, seat: Seat, places: readonly PlaceCard[]): readonly string[] {
  const able = hook.trigger.agents.filter((one) => hasMoment(hook, one));
  const lacking = able.filter((one) => !folderFor(one, nameOf(seat), places));
  return lacking.length === able.length || seat.state === "registered" ? lacking : [];
}

// Tisty takes what asks the person only within a second of their click, and their yes counts as one.
/** Has the person give the folders it goes to, read the script, and say yes to the line that runs it in each file. */
export async function registerHook(hook: Whole, seat: Seat, known: Known, used: string): Ended {
  const distro = nameOf(seat);
  const waiting = seat.state === "registered" ? seat.stands.flatMap(({ waits }) => waits ?? []) : [];
  if (waiting.length > 0) return settleEach(waiting);
  const lacking = foldersFor(hook, seat, known.places);
  let { places } = known;
  if (lacking.length > 0) {
    const { answer, items } = await call("places.ask", {
      ...foldersAsked(lacking, known.isWindows),
      ...(distro !== null && { distros: true }),
    });
    if (answer !== "done") return DECLINED;
    const names = new Set(items.map(({ place }) => place));
    places = [...items, ...places.filter(({ place }) => !names.has(place))];
  }
  const links = hook.trigger.agents.flatMap((agent) => linkFor(hook, agent, distro, { ...known, places }));
  if (links.length === 0) return DECLINED;
  if (seat.state !== "registered") {
    const { answer } = await call("processes.keep", { scripts: [askedFor(hook, distro, places, used)] });
    if (ended(answer) !== "done") return DECLINED;
    await keepApproved(hook.doc, known.approved.get(hook.doc), { [seat.script]: printOf(hook, distro) });
  }
  const { answer } = await putIn(links);
  return answer === "done" ? takeOut(seat.left) : DECLINED;
}

/** Takes the line that runs it out of each file, and then what the person approved: a line never stays with nothing to run. */
export async function takeOutHook({ script, mirrors }: Seat, { scripts }: Known): Ended {
  const { answer } = await takeOut(mirrors);
  if (answer !== "done") return DECLINED;
  if (scripts.has(script)) await call("processes.drop", { script });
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
  const links = now.flatMap((seat) => hook.trigger.agents.flatMap((agent) => linkFor(hook, agent, nameOf(seat), known)));
  if (links.length > 0) await putIn(links);
}
