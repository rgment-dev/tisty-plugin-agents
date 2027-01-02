import type { Activity, AgentRow, Thing } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import { type Figures, type Period, startOf } from "../core/hook-figures.ts";
import { isUnused } from "../core/skill-use.ts";
import { pages } from "./docs.ts";

const THINGS_AT_MOST = 50;
const MARK = "count-from";

export type Has = (permission: string) => boolean;

interface Counted {
  readonly from?: Date;
  readonly countFrom?: Date;
}

const two = (many: number): string => String(many).padStart(2, "0");

/** A moment as Tisty takes it: in the person's own time, to the minute. */
const momentOf = (at: Date): string =>
  `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}T${two(at.getHours())}:${two(at.getMinutes())}`;

const thingOf = (doc: string): Thing => ({ doc });

/** What happened to each document; one that Tisty tells nothing of is not in it. */
export async function activitiesOf(
  docs: readonly string[],
  { from, countFrom }: Counted = {},
): Promise<ReadonlyMap<string, Activity>> {
  const window = {
    ...(from && { from: momentOf(from) }),
    ...(countFrom && { countFrom: momentOf(countFrom) }),
  };
  const batches = Array.from({ length: Math.ceil(docs.length / THINGS_AT_MOST) }, (_, at) =>
    docs.slice(at * THINGS_AT_MOST, (at + 1) * THINGS_AT_MOST),
  );
  const told = await Promise.all(
    batches.map(async (batch) => {
      const { items } = await call("activity.get", { of: batch.map(thingOf), ...window });
      return items.flatMap(({ activity }, at) =>
        activity ? [[batch[at], activity] as const] : [],
      );
    }),
  );
  return new Map(told.flat());
}

const dateIn = (value: unknown): Date | undefined => {
  const at = typeof value === "string" ? new Date(value) : undefined;
  return at && !Number.isNaN(at.getTime()) ? at : undefined;
};

/** What was kept of it. Without that, or the permission to keep it, it is counted whole. */
const markOf = async (doc: string, has: Has): Promise<Date | undefined> =>
  has("store.own")
    ? call("store.get", { key: MARK, of: thingOf(doc) }).then(
        ({ value }) => dateIn(value),
        () => undefined,
      )
    : undefined;

const marks = async (): Promise<ReadonlyMap<string, Date>> => {
  const all = (await pages((after) => call("store.getAll", { key: MARK, ...after }))).flatMap(
    ({ items }) => items,
  );
  return new Map(
    all.flatMap(({ of, value }) => {
      const at = dateIn(value);
      return at && of && "doc" in of && of.doc ? [[of.doc, at] as const] : [];
    }),
  );
};

export async function setMark(doc: string, from: Date): Promise<{ readonly answer: "done" }> {
  await call("store.set", { key: MARK, of: thingOf(doc), value: from.toISOString() });
  return { answer: "done" };
}

/** Of what it did in the month, only that of the period. */
async function countedOf(
  doc: string,
  month: Activity,
  period: Period,
  now: Date,
  countFrom?: Date,
): Promise<Activity | undefined> {
  const from = startOf(month, period, now);
  return from ? (await activitiesOf([doc], { from, countFrom })).get(doc) : month;
}

/** How a hook has run in that period, or null when Tisty does not tell. */
export async function figuresOf(
  doc: string,
  period: Period,
  has: Has,
  now = new Date(),
): Promise<Figures | null> {
  const mark = await markOf(doc, has);
  const month = (await activitiesOf([doc], { countFrom: mark })).get(doc);
  if (!month) return null;
  const counted = await countedOf(doc, month, period, now, mark);
  return counted ? { month, counted, period, mark: mark ?? null } : null;
}

/** How each hook has run since its last change, or since the person set its count back. */
export async function sinceChangeOf(
  docs: readonly string[],
  has: Has,
  now = new Date(),
): Promise<ReadonlyMap<string, Activity>> {
  if (docs.length === 0 || !has("activity.read")) return new Map();
  const none: ReadonlyMap<string, Date> = new Map();
  const marked = has("store.own") ? await marks().catch(() => none) : none;
  const told = await Promise.all([
    activitiesOf(docs.filter((doc) => !marked.has(doc))),
    ...docs
      .filter((doc) => marked.has(doc))
      .map((doc) => activitiesOf([doc], { countFrom: marked.get(doc) })),
  ]);
  const counted = await Promise.all(
    told
      .flatMap((one) => [...one])
      .map(async ([doc, month]) => {
        const since = await countedOf(doc, month, "change", now, marked.get(doc));
        return since ? [[doc, since] as const] : [];
      }),
  );
  return new Map(counted.flat());
}

/** Those of these skills nobody used in the month. None where that cannot be told. */
export async function unusedOf(
  skills: readonly AgentRow[],
  has: Has,
): Promise<readonly AgentRow[]> {
  if (!has("activity.read")) return [];
  const told = await activitiesOf(skills.map((one) => one.id)).catch(() => null);
  return skills.filter(({ id }) => isUnused(told?.get(id)));
}
