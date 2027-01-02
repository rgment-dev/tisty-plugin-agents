import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Activity, ScorePart } from "tisty-api";
import {
  calendar,
  type Figures,
  hasRun,
  hasSpark,
  isMonth,
  markAt,
  startOf,
  toolsOf,
  unexplained,
  warnedOf,
  weakestOf,
} from "../../src/core/hook-figures.ts";
import {
  factsSaid,
  type Measured,
  ratedSince,
  restSaid,
  sinceSaid,
  slowSaid,
  toolSaid,
  unratedSaid,
  versionSaid,
  warningsSaid,
} from "../../src/ui/saying/figures.ts";
import { wordsIn } from "../../src/words/index.ts";
import { activity, dayKey, dayOf, daysAgo, fullActivity, quietActivity, slowActivity } from "../samples.ts";

const words = wordsIn("en");
const TIMEOUT = 10;
const figures = (month: Activity, over: Partial<Figures> = {}): Figures => ({
  month,
  counted: month,
  period: "month",
  mark: null,
  ...over,
});
const of = (month = fullActivity(), over: Partial<Figures> = {}): Measured => ({
  figures: figures(month, over),
  event: "before-tool",
  words,
});
const part = (score: number | null): ScorePart => ({ name: "", score, said: "", advice: null });
const warned = (month: Activity) => warningsSaid(warnedOf(month, TIMEOUT), words);

describe("the days of a hook", () => {
  it("are the last thirty, today last, with a mark where its version of now began", () => {
    const bars = calendar(figures(fullActivity()));
    assert.equal(bars.length, 30);
    assert.equal(bars.at(-1)?.day, dayKey(new Date()));
    assert.deepEqual(
      bars.filter((one) => one.starts).map((one) => one.day),
      [dayKey(daysAgo(1))],
    );
  });

  it("carry no mark when nothing ran before the version of now", () => {
    const versions = [{ version: "v1", since: daysAgo(3).toISOString(), runs: 328, score: 2 }];
    assert.ok(calendar(figures(fullActivity({ versions }))).every((one) => !one.starts));
  });

  it("are drawn only from three days with calls", () => {
    assert.equal(hasSpark(figures(fullActivity())), true);
    assert.equal(hasSpark(figures(activity())), false);
  });
});

describe("from when a hook is counted", () => {
  const now = new Date(2026, 5, 10, 15, 30, 20);
  const since = "2026-05-15T10:00:00Z";
  const changed = "2026-06-08T12:00:00Z";
  const versions = [{ version: "v2", since: changed, runs: 1, score: null }];

  it("is its last change, or the day of it where its history is not told", () => {
    const at = startOf(activity({ versions, since }), "change", now);
    assert.equal(at?.toISOString(), new Date(changed).toISOString());
    const days = [dayOf("2026-06-03", { changes: 2 }), dayOf("2026-06-04", { changes: 0 })];
    const day = startOf(activity({ days, since }), "change", now);
    assert.deepEqual(day, new Date(2026, 5, 3));
  });

  it("is seven days ending today, or all of the month", () => {
    assert.deepEqual(startOf(activity({ since }), "week", now), new Date(2026, 5, 4));
    assert.equal(startOf(activity({ since }), "month", now), null);
  });

  it("is never before the month as it is told", () => {
    const late = activity({ versions, since: "2026-06-09T10:00:00Z" });
    assert.equal(startOf(late, "change", now), null);
    assert.equal(startOf(late, "week", now), null);
  });

  it("is from the next minute when counted from now, and thirty days back when again all", () => {
    assert.deepEqual(markAt(true, now), new Date(2026, 5, 10, 15, 31));
    assert.equal(now.getTime() - markAt(false, now).getTime(), 30 * 86_400_000);
  });

  it("can be undone while nothing ran since, and holds no more once it is a month old", () => {
    assert.equal(hasRun(figures(quietActivity())), false);
    assert.equal(hasRun(figures(quietActivity(), { mark: daysAgo(1) })), true);
    assert.equal(hasRun(figures(quietActivity(), { mark: daysAgo(31) })), false);
    assert.equal(isMonth(figures(activity(), { mark: daysAgo(1) })), false);
  });
});

describe("a grade and what explains it", () => {
  it("names the lowest of the parts that have a grade", () => {
    assert.equal(weakestOf([part(null), part(4), part(1)])?.score, 1);
    assert.equal(weakestOf([]), null);
  });

  it("tells what Tisty noticed only where no part explains the grade", () => {
    const said = (over: Partial<Activity>) => unexplained(fullActivity(over)).map((one) => one.said);
    const credential = "Its script reads like it holds a credential.";
    assert.deepEqual(said({}), []);
    assert.deepEqual(said({ score: 1 }), [credential]);
    assert.deepEqual(said({ score: null }), [credential]);
  });

  it("says why there is none yet, and never that a part of the month is hardly used", () => {
    const few = activity({ days: [dayOf("2026-06-01", { runs: 3 })], score: null });
    assert.equal(unratedSaid(of(few)), "Hardly used: 3 calls in 30 days");
    assert.equal(unratedSaid(of(few, { period: "week" })), "No rating yet");
    assert.equal(unratedSaid(of(activity({ score: null }))), "No rating yet");
  });

  it("says from when it counts beside the figures of other days", () => {
    const since = (over: Partial<Figures>) => ratedSince(of(fullActivity(), over));
    const mark = new Date();
    assert.equal(since({ period: "change" }), null);
    assert.equal(since({ period: "week" }), "since the last change");
    assert.equal(since({ period: "week", mark: daysAgo(5) }), "since the last change");
    assert.match(since({ period: "week", mark }) ?? "", /^since [A-Z][a-z]{2} \d+$/);
  });
});

describe("the warnings of a hook", () => {
  it("are that it is slow and why calls went through unchecked", () => {
    const [slow, unchecked] = warned(fullActivity());
    assert.match(slow ?? "", /^Its slow time reaches 95% of its deadline/);
    assert.equal(
      unchecked,
      "3 calls went through unchecked in the last 7 days, mostly because it ran out of time",
    );
    assert.equal(warned(slowActivity()).length, 1);
    assert.deepEqual(warned(activity()), []);
  });

  it("give no reason when what Tisty tells of its calls does not prove it", () => {
    const [latest] = fullActivity().latest;
    assert.ok(latest);
    assert.equal(
      warned(fullActivity({ latest: [latest] }))[1],
      "3 calls went through unchecked in the last 7 days",
    );
  });

  it("name no days when it counts from less than a week ago", () => {
    const [, unchecked] = warned(fullActivity({ since: daysAgo(2).toISOString() }));
    assert.match(unchecked ?? "", /^3 calls went through unchecked, mostly/);
  });

  it("name no days for the calls since a change of this week", () => {
    const days = fullActivity().days.slice(1);
    assert.match(warned(fullActivity({ days }))[1] ?? "", /^3 calls went through unchecked, mostly/);
  });

  it("leave out what went through unchecked before this week", () => {
    const days = [dayOf(dayKey(daysAgo(8)), { runs: 9, failed: 9 })];
    assert.deepEqual(warned(activity({ days })), []);
  });
});

describe("the figures of a hook in words", () => {
  const { most, rest } = toolsOf(fullActivity());

  it("say how long in seconds, minutes or hours", () => {
    const [tool] = most;
    assert.ok(tool);
    const lasting = (tookMs: number) =>
      toolSaid({ ...tool, tookMs, stopped: 0 }, of()).split(" · ")[2];
    assert.equal(lasting(9_000), "9 s");
    assert.equal(lasting(65_000), "1 min 5 sec");
    assert.equal(lasting(120_000), "2 min");
    assert.equal(lasting(3_600_000), "1 hr");
    assert.equal(lasting(3_725_000), "1 hr 2 min");
  });

  it("name the three tools that take the most, and add up the others", () => {
    assert.deepEqual(most.map((one) => one.name), ["Bash", "Edit", "Read"]);
    assert.ok(rest);
    assert.equal(restSaid(rest, words), "and 3 more tools (40 calls, 9 s)");
  });

  it("list what it has done since its first call", () => {
    assert.deepEqual(factsSaid(of()), ["328 calls", "2 stopped", "1 hr 2 min added to your agents"]);
    assert.equal(sinceSaid(of(activity())), "since Jun 1");
    const [slowest] = fullActivity().slowest;
    assert.ok(slowest);
    assert.match(slowSaid(slowest, of()), /^12 s · No tool · .+ · stopped it$/);
  });

  it("say a turn handed back where the hook runs on stop", () => {
    assert.equal(factsSaid({ ...of(), event: "stop" })[1], "2 turns handed back");
  });

  it("rate each version it knows", () => {
    const [latest, , first] = fullActivity().versions;
    assert.ok(latest && first);
    assert.deepEqual(versionSaid(latest, true, words), ["The latest to run", "2 of 5", "40 calls"]);
    assert.deepEqual(versionSaid(first, false, words), [
      "An earlier one (since Jun 1)",
      "no rating",
      "200 calls",
    ]);
  });
});
