import type { Activity, ActivityDay, ActivityNote, ActivityShare, RunEnd, ScorePart } from "tisty-api";

const SPARK_DAYS = 3;
const WINDOW_DAYS = 30;
const WEEK_DAYS = 7;
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const TOOLS_SHOWN = 3;
const NEAR_DEADLINE = 0.8;

/** Which of its runs the card counts: those since its last change, of a week or of the month. */
export type Period = "change" | "week" | "month";

/** How a hook has run, as Tisty tells it. */
export interface Figures {
  /** All it knows: what it thinks of it and its versions come from here. */
  readonly month: Activity;
  /** Only the runs of the period. */
  readonly counted: Activity;
  readonly period: Period;
  /** From when the person wants them counted, or null when they never said so here. */
  readonly mark: Date | null;
}

const dayKey = (at: Date): string =>
  `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
const dayBack = (now: Date, days: number): Date =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
/** That day in the person's own time, since a day alone is read as one in UTC. */
const startOfDay = (day: string): Date => new Date(`${day}T00:00`);

const total = (days: readonly ActivityDay[], of: "runs" | "stopped" | "failed" | "tookMs"): number =>
  days.reduce((sum, one) => sum + (one[of] ?? 0), 0);

export const callsIn = ({ days }: Activity): number => total(days, "runs");
export const stoppedIn = ({ days }: Activity): number => total(days, "stopped");
export const tookIn = ({ days }: Activity): number => total(days, "tookMs");

/** When its version of now began. Without its history it is the last day it changed. */
function changedAt({ versions, days }: Activity): Date | null {
  const [now] = versions;
  if (now) return new Date(now.since);
  const last = days.findLast((one) => (one.changes ?? 0) > 0);
  return last ? startOfDay(last.day) : null;
}

/** From when to ask for the runs of a period, or null when the month as told holds no other. */
export function startOf(month: Activity, period: Period, now: Date): Date | null {
  if (period === "month") return null;
  const from = period === "week" ? dayBack(now, WEEK_DAYS - 1) : changedAt(month);
  const since = month.since === null ? null : new Date(month.since);
  return from && (since === null || from > since) ? from : null;
}

/** What to keep so that it counts from now, or again all there is. */
export const markAt = (fromNow: boolean, now: Date): Date =>
  fromNow
    ? new Date(Math.ceil(now.getTime() / MINUTE_MS) * MINUTE_MS)
    : new Date(now.getTime() - WINDOW_DAYS * DAY_MS);

export const isMarked = ({ mark }: Figures, now = new Date()): boolean =>
  mark !== null && mark > markAt(false, now);

/** Whether there is anything to count, or the person has to be able to count it all again. */
export const hasRun = (figures: Figures): boolean =>
  callsIn(figures.month) > 0 || isMarked(figures);

export const isMonth = (figures: Figures): boolean =>
  figures.period === "month" && !isMarked(figures);

/** The first of the days counted, or from when they are. */
export function firstAt({ counted, month }: Figures): Date | null {
  const day = counted.days.find((one) => (one.runs ?? 0) > 0)?.day;
  if (day) return startOfDay(day);
  const since = counted.since ?? month.since;
  return since === null ? null : new Date(since);
}

export interface Bar {
  readonly day: string;
  readonly calls: number;
  readonly unchecked: number;
  readonly acted: number;
  readonly starts: boolean;
}

/** The calls of each of the last days, with a mark on the one its version of now began. */
export function calendar({ counted, month }: Figures, now = new Date()): Bar[] {
  const by = new Map(counted.days.map((one) => [one.day, one]));
  const [version] = month.versions;
  const since = version ? dayKey(new Date(version.since)) : null;
  const bars = Array.from({ length: WINDOW_DAYS }, (_, at): Bar => {
    const day = dayKey(dayBack(now, WINDOW_DAYS - 1 - at));
    const one = by.get(day);
    return {
      day,
      calls: one?.runs ?? 0,
      unchecked: one?.failed ?? 0,
      acted: one?.stopped ?? 0,
      starts: false,
    };
  });
  // A mark only where an earlier version ran before it in the window.
  const at = since === null ? -1 : bars.findIndex((one) => one.day === since);
  const starts = at > 0 && bars.slice(0, at).some((one) => one.calls > 0);
  return starts ? bars.map((one, n) => (n === at ? { ...one, starts } : one)) : bars;
}

export const hasSpark = ({ counted }: Figures): boolean =>
  counted.days.filter((one) => (one.runs ?? 0) > 0).length >= SPARK_DAYS;

export const weakestOf = (parts: readonly ScorePart[]): ScorePart | null =>
  parts
    .filter((part) => part.score !== null)
    .reduce<ScorePart | null>(
      (low, part) => (low === null || (part.score ?? 5) < (low.score ?? 5) ? part : low),
      null,
    );

/** What Tisty remarks that no part of the score says already. */
export const notesOf = ({ notes, parts }: Activity): readonly ActivityNote[] =>
  notes.filter(({ said }) => !parts.some((part) => part.said === said));

/** The remarks to tell beside the score, where the parts do not explain it: there is none yet, or it is under all of them. */
export function unexplained(month: Activity): readonly ActivityNote[] {
  if (month.score === null) return notesOf(month).filter(({ tone }) => tone !== "good");
  const weakest = weakestOf(month.parts)?.score ?? null;
  if (weakest !== null && weakest <= month.score) return [];
  return notesOf(month).filter(({ tone }) => tone === "warning");
}

export interface Shares {
  readonly most: readonly ActivityShare[];
  readonly rest: { readonly many: number; readonly times: number; readonly tookMs: number } | null;
}

/** The tools its time goes to, and what the others add up to. */
export function toolsOf({ about }: Activity): Shares {
  const all = [...about].sort((one, two) => two.tookMs - one.tookMs);
  const [most, rest] = [all.slice(0, TOOLS_SHOWN), all.slice(TOOLS_SHOWN)];
  const sum = (of: "times" | "tookMs") => rest.reduce((so, one) => so + one[of], 0);
  return {
    most,
    rest: rest.length > 0 ? { many: rest.length, times: sum("times"), tookMs: sum("tookMs") } : null,
  };
}

export interface Warned {
  /** How much of its deadline its slow runs take, when that is near all of it. */
  readonly slowShare: number | null;
  /** How many calls of the last days went through unchecked. */
  readonly unchecked: number;
  /** Why most of them did, when that can be told. */
  readonly most: RunEnd | null;
  /** Whether it was counted all those days. */
  readonly isWeek: boolean;
}

const FINE: readonly RunEnd[] = ["ran", "not-allowed", "off"];

function mostOf({ latest }: Activity, since: Date, all: number): RunEnd | null {
  const many = new Map<RunEnd, number>();
  for (const { at, ended } of latest)
    if (ended && !FINE.includes(ended) && new Date(at) >= since)
      many.set(ended, (many.get(ended) ?? 0) + 1);
  const [top] = [...many].sort(([, one], [, two]) => two - one);
  return top && top[1] * 2 > all ? top[0] : null;
}

/** What is amiss in how it ran lately, of the runs counted, or null. */
export function warnedOf(counted: Activity, timeoutSeconds: number, now = new Date()): Warned | null {
  const week = dayBack(now, WEEK_DAYS - 1);
  const unchecked = total(
    counted.days.filter(({ day }) => day >= dayKey(week)),
    "failed",
  );
  const share = counted.slowMs === null ? 0 : counted.slowMs / (timeoutSeconds * 1000);
  const slowShare = share >= NEAR_DEADLINE ? share : null;
  if (slowShare === null && unchecked === 0) return null;
  const [first] = counted.days;
  const isWeek =
    first !== undefined &&
    first.day <= dayKey(week) &&
    counted.since !== null &&
    new Date(counted.since) <= week;
  return { slowShare, unchecked, most: mostOf(counted, week, unchecked), isWeek };
}
