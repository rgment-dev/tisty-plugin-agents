import type { Activity, ActivityShare, Deed, HookEvent, RunEnd, RunVersion } from "tisty-api";
import {
  callsIn,
  type Figures,
  firstAt,
  isMarked,
  isMonth,
  type Shares,
  stoppedIn,
  tookIn,
  type Warned,
} from "../../core/hook-figures.ts";
import { stamped } from "../../words/format.ts";
import type { Counted, Speech, Word } from "../../words/index.ts";

const LITTLE_USE = 20;

const ENDED: readonly (readonly [RunEnd, Counted])[] = [
  ["timed-out", "hookMeterTimedOut"],
  ["cut", "hookMeterCutByAgent"],
  ["failed", "hookMeterFailed"],
  ["changed", "hookMeterChanged"],
  ["no-interpreter", "hookMeterNoInterpreter"],
  ["not-started", "hookMeterNotStarted"],
  ["not-set-up", "hookMeterUnregistered"],
  ["no-distro", "hookMeterDistroUnread"],
  ["not-allowed", "hookMeterNotAllowed"],
  ["off", "hookMeterTurnedOff"],
];

const REASON: Partial<Record<RunEnd, Word>> = {
  failed: "hookMeterWhyFailed",
  "timed-out": "hookMeterWhyTimedOut",
  cut: "hookMeterWhyCutByAgent",
  changed: "hookMeterWhyChanged",
  "not-set-up": "hookMeterWhyUnregistered",
  "no-interpreter": "hookMeterWhyNoInterpreter",
  "not-started": "hookMeterWhyNotStarted",
  "no-distro": "hookMeterWhyDistroUnread",
};

export interface Measured {
  readonly figures: Figures;
  readonly event: HookEvent;
  readonly words: Speech;
}

const seconds = ({ locale }: Speech, ms: number): string =>
  `${new Intl.NumberFormat(locale, { maximumFractionDigits: ms < 10_000 ? 1 : 0 }).format(ms / 1000)} s`;

const percent = ({ locale }: Speech, share: number): string =>
  new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(share);

const dayAndMonth = ({ locale }: Speech, at: Date): string =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(at);

const since = (at: Date, words: Speech): string =>
  words.fill("hookFactSince", dayAndMonth(words, at));

export const endsSaid = ({ ends }: Activity, { perCount }: Speech): string[] =>
  ENDED.flatMap(([ended, word]) => {
    const times = ends.find((one) => one.ended === ended)?.times ?? 0;
    return times > 0 ? [perCount(word, times)] : [];
  });

export function warningsSaid(warned: Warned | null, words: Speech): string[] {
  if (!warned) return [];
  const { slowShare, unchecked, most, isWeek } = warned;
  const said: string[] = [];
  if (slowShare !== null) said.push(words.fill("hookMeterSlow", percent(words, slowShare)));
  if (unchecked > 0) {
    const reason = most ? REASON[most] : undefined;
    // Counted from less than a week ago, they are not those of the whole week.
    const count = words.perCount(
      isWeek ? "hookMeterUnchecked" : "hookMeterUncheckedSince",
      unchecked,
    );
    said.push(reason ? words.fill("hookMeterMostly", count, words.t(reason)) : count);
  }
  return said;
}

/** From when the rating counts, where the figures beside it count from another day. */
export function ratedSince({ figures, words }: Measured): string | null {
  const { period, mark, month } = figures;
  if (period === "change" || month.score === null) return null;
  const [version] = month.versions;
  const isSinceMark = mark !== null && isMarked(figures) && (!version || mark > new Date(version.since));
  return isSinceMark ? since(mark, words) : words.t("hookSinceChange");
}

export function unratedSaid({ figures, words }: Measured): string {
  const calls = callsIn(figures.month);
  return isMonth(figures) && calls < LITTLE_USE
    ? words.perCount("hookScoreLittle", calls)
    : words.t("hookScoreNone");
}

function lasted(words: Speech, ms: number): string {
  if (ms < 60_000) return seconds(words, ms);
  const all = Math.round(ms / 1000);
  const [hours, minutes, rest] = [Math.floor(all / 3600), Math.floor((all % 3600) / 60), all % 60];
  const unit = (many: number, name: "hour" | "minute" | "second") =>
    new Intl.NumberFormat(words.locale, {
      style: "unit",
      unit: name,
      unitDisplay: "short",
    }).format(many);
  if (hours > 0)
    return minutes > 0 ? `${unit(hours, "hour")} ${unit(minutes, "minute")}` : unit(hours, "hour");
  return rest > 0 ? `${unit(minutes, "minute")} ${unit(rest, "second")}` : unit(minutes, "minute");
}

const stoppedSaid = (count: number, { event, words }: Measured): string =>
  words.perCount(event === "stop" ? "hookFactHandedBack" : "hookFactStopped", count);

export function factsSaid(of: Measured): string[] {
  const { figures, words } = of;
  const { counted } = figures;
  const [stopped, took] = [stoppedIn(counted), tookIn(counted)];
  return [
    words.perCount("hookFactRan", callsIn(counted)),
    ...(stopped > 0 ? [stoppedSaid(stopped, of)] : []),
    ...(took > 0 ? [words.fill("hookFactAdded", lasted(words, took))] : []),
  ];
}

export const sinceSaid = ({ figures, words }: Measured): string => {
  const at = firstAt(figures);
  return at ? since(at, words) : words.t("hookCountLabel");
};

export const toolSaid = ({ name, times, tookMs, stopped }: ActivityShare, of: Measured): string =>
  [
    name ?? of.words.t("hookMeterNoTool"),
    of.words.perCount("hookFactRan", times),
    lasted(of.words, tookMs),
    ...(stopped ? [stoppedSaid(stopped, of)] : []),
  ].join(" · ");

export const restSaid = ({ many, times, tookMs }: NonNullable<Shares["rest"]>, words: Speech): string =>
  words.perCount("hookMoreRest", many, {
    name: `${words.perCount("hookFactRan", times)}, ${lasted(words, tookMs)}`,
  });

export const slowSaid = (
  { tookMs, about, at, stopped }: Deed,
  { event, words }: Measured,
  now = new Date(),
): string =>
  [
    seconds(words, tookMs ?? 0),
    about ?? words.t("hookMeterNoTool"),
    stamped(words, at, now),
    ...(stopped ? [words.t(event === "stop" ? "hookSlowHandedBack" : "hookSlowStopped")] : []),
  ].join(" · ");

export const placeSaid = (
  { name, times }: Pick<ActivityShare, "name" | "times">,
  { t, fill, perCount }: Speech,
): string =>
  [
    name === null ? t("agentHookSeatHere") : fill("agentHookInDistro", name),
    perCount("hookFactRan", times),
  ].join(" · ");

/** One of its versions: which, its rating and how many times it ran. */
export const versionSaid = (
  one: RunVersion,
  isLatest: boolean,
  words: Speech,
): readonly [string, string, string] => [
  isLatest
    ? words.t("hookMeterLatestVersion")
    : words.fill("hookMeterOlderVersion", since(new Date(one.since), words)),
  one.score === null ? words.t("hookVersionNoGrade") : words.fill("hookScoreOf", String(one.score)),
  words.perCount("hookFactRan", one.runs),
];
