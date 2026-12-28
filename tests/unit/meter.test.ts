import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { HookMeter, MeterScorePart } from "tisty-api";
import { calendar, hasSpark, timesOf, weakestOf } from "../../src/core/hook-meter.ts";
import {
  adviceSaid,
  factsSaid,
  gradeOf,
  type Measured,
  partSaid,
  sinceSaid,
  slowSaid,
  toolSaid,
  waitSaid,
  warningsSaid,
  weakestSaid,
} from "../../src/ui/saying/meter.ts";
import { wordsIn } from "../../src/words/index.ts";
import { dayKey, daysAgo, fullMeter, meter } from "../samples.ts";

const words = wordsIn("en");
const of: Measured = {
  meter: fullMeter(),
  isMonth: true,
  period: "change",
  event: "before-tool",
  words,
};
const part = (why: MeterScorePart["why"], more: Partial<MeterScorePart> = {}): MeterScorePart => ({
  kind: "effect",
  grade: 3,
  why,
  advice: null,
  ...more,
});

describe("the days of a hook", () => {
  it("are the last thirty, today last, with a mark where its version of now began", () => {
    const bars = calendar(fullMeter());
    assert.equal(bars.length, 30);
    assert.equal(bars.at(-1)?.day, dayKey(new Date()));
    assert.deepEqual(
      bars.filter((one) => one.starts).map((one) => one.day),
      [dayKey(daysAgo(1))],
    );
  });

  it("carry no mark when nothing ran before the version of now", () => {
    assert.ok(calendar(meter()).every((one) => !one.starts && one.calls === 0));
  });

  it("are drawn only from three days with calls", () => {
    assert.equal(hasSpark(fullMeter()), true);
    assert.equal(hasSpark(meter()), false);
  });

  it("take the times from the meter, whose versions are only of the calls counted", () => {
    const all = fullMeter();
    assert.equal(timesOf(all), all);
  });

  it("take the times of the version of now, or of all of them, in a Tisty that counts no period", () => {
    const { markedAt: _, ...older } = fullMeter();
    assert.equal(timesOf(older as HookMeter).calls, 140);
    assert.equal(timesOf({ ...older, version: null } as HookMeter).calls, 40);
  });

  it("name the lowest of the parts that have a grade", () => {
    const parts = [
      part("all", { grade: null }),
      part("on", { grade: 4 }),
      part("early", { grade: 1 }),
    ];
    assert.equal(weakestOf(parts)?.why, "early");
    assert.equal(weakestOf([]), null);
  });
});

describe("why a part has its grade", () => {
  const cases: readonly (readonly [MeterScorePart, string | null])[] = [
    [part("all", { kind: "reliable" }), "Every call was checked."],
    [part("all", { kind: "fits" }), "It runs as it declares."],
    [part("some", { count: 2, of: 1200 }), "2 of 1,200 calls went through unchecked."],
    [part("published", { count: 1 }), "1 unchecked call published to a remote."],
    [part("on", { count: 1, name: "Bash" }), "It stopped 1 call, on Bash."],
    [
      part("on", { count: 2, share: 0.5 }),
      "It stopped 2 calls. 50% of its calls are on tools where it never acted.",
    ],
    [part("spread", { share: 0.5 }), "50% of its calls are on tools where it never acted."],
    [part("never", { count: 7 }), "It ran 7 times and never changed anything."],
    [part("early"), "It has not stopped anything yet: too soon to tell."],
    [part("unseen"), "At this moment Tisty only sees that it runs, not what it does."],
    [part("narrow", { name: "shell" }), "It declares any tool and has only acted on Terminal."],
    [part("silent", { name: "codex" }), "Codex is on its list and never called it."],
    [part("unasked", { name: "codex" }), "Codex calls it without your yes."],
    [
      part("deaf", { count: 1 }),
      "It ended with 2 in 1 call, which changes nothing at this moment.",
    ],
    [part("mute", { count: 2 }), "2 of its stops gave the agent no reason."],
  ];
  for (const [given, said] of cases)
    it(`says ${given.why} of ${given.kind}`, () => assert.equal(partSaid(given, of), said));

  const week: Measured = { ...of, isMonth: false, period: "week" };
  const since: readonly (readonly [MeterScorePart, string])[] = [
    [part("all", { kind: "reliable" }), "Every call since the last change was checked."],
    [part("some", { count: 2, of: 12 }), "2 of 12 calls since the last change went through unchecked."],
    [
      part("published", { count: 1 }),
      "1 unchecked call published to a remote since the last change.",
    ],
    [part("on", { count: 9, name: "Bash" }), "It stopped 9 calls since the last change, all on Bash."],
    [
      part("on", { count: 2, share: 0.5 }),
      "It stopped 2 calls since the last change. 50% of its calls are on tools where it never acted.",
    ],
    [
      part("spread", { share: 0.5 }),
      "50% of its calls since the last change are on tools where it never acted.",
    ],
    [part("never", { count: 7 }), "It ran 7 times since the last change and never changed anything."],
    [part("early"), "It has not stopped anything yet since the last change: too soon to tell."],
    [
      part("deaf", { count: 1 }),
      "It ended with 2 in 1 call since the last change, which changes nothing at this moment.",
    ],
    [part("mute", { count: 2 }), "2 of its stops since the last change gave the agent no reason."],
  ];
  for (const [given, said] of since)
    it(`says from when it counts ${given.why} of ${given.kind} beside the figures of 7 days`, () =>
      assert.equal(partSaid(given, week), said));

  it("says the day instead when they count it from one of their own, or the version began later", () => {
    const { score } = fullMeter();
    assert.ok(score);
    const markedAt = "2026-06-02T12:00:00Z";
    const marked = fullMeter({ markedAt, score: { ...score, sinceAt: "2026-06-10T12:00:00Z" } });
    const stopped = part("on", { count: 9, name: "Bash" });
    assert.equal(
      partSaid(stopped, { ...week, meter: marked }),
      "It stopped 9 calls since Jun 10, all on Bash.",
    );
    const unknown = fullMeter({ markedAt, score: null });
    assert.equal(partSaid(stopped, { ...week, meter: unknown }), "It stopped 9 calls, all on Bash.");
  });

  it("says nothing of when in a Tisty that counts no period", () => {
    const { markedAt: _, ...older } = fullMeter();
    const month: Measured = { ...week, period: "month", meter: older as HookMeter };
    assert.equal(partSaid(part("on", { count: 9 }), month), "It stopped 9 calls.");
  });

  it("says the speed, and the deadline only when asked for all", () => {
    const speed = part("said", { kind: "fast" });
    const said = "It usually takes 0.2 s; one call in ten takes over 2 s.";
    assert.equal(partSaid(speed, of), said);
    assert.equal(partSaid(speed, of, true), `${said} Its deadline is 3 s.`);
  });

  it("says a turn handed back where the hook runs on stop", () => {
    const stop: Measured = { ...of, event: "stop" };
    assert.equal(partSaid(part("on", { count: 1 }), stop), "It handed the turn back 1 time.");
  });

  it("says nothing of a reason Tisty added since", () => {
    assert.equal(partSaid(part("newer" as MeterScorePart["why"]), of), null);
  });

  it("advises what to do, and nothing when it cannot name the tools", () => {
    assert.equal(
      adviceSaid(part("some", { advice: "faster" }), words),
      "Make the script faster: what weighs is the wait on every call.",
    );
    assert.equal(adviceSaid(part("narrow", { advice: "narrow" }), words), null);
    assert.equal(adviceSaid(part("all"), words), null);
  });
});

describe("a grade and its figures", () => {
  it("warns that it is slow and why calls went through unchecked", () => {
    const [slow, unchecked] = warningsSaid(fullMeter(), words);
    assert.match(slow ?? "", /^Its slow time reaches 10% of its deadline/);
    assert.equal(
      unchecked,
      "3 calls went through unchecked in the last 7 days, mostly because it ran out of time",
    );
    assert.deepEqual(warningsSaid(meter(), words), []);
  });

  it("names no days for what went through unchecked when it counts from less than a week ago", () => {
    const [, unchecked] = warningsSaid(fullMeter({ firstAt: daysAgo(2).toISOString() }), words);
    assert.match(unchecked ?? "", /^3 calls went through unchecked, mostly/);
  });

  it("says why there is no grade yet", () => {
    const { score } = meter();
    assert.ok(score);
    const waiting = {
      ...score,
      grade: null,
      wait: { hours: 2, ofHours: 10, calls: 30, ofCalls: 20 },
    };
    assert.equal(waitSaid({ ...of, meter: meter({ ran: 3 }) }), "Hardly used: 3 calls in 30 days");
    assert.equal(waitSaid({ ...of, meter: meter() }), "No rating yet");
    assert.equal(
      waitSaid({ ...of, meter: meter({ score: waiting }) }),
      "No rating yet · 2 of 10 hours of use",
    );
  });

  it("never says it is hardly used of a part of the month", () => {
    const few = { ...of, meter: meter({ ran: 3 }), isMonth: false };
    assert.equal(waitSaid(few), "No rating yet");
  });

  it("names the signal that caps it, or else its weakest part", () => {
    const { score } = fullMeter();
    assert.ok(score);
    const capped = { ...of, meter: fullMeter({ score: { ...score, cap: "secret" } }) };
    assert.equal(weakestSaid(capped), "Its script reads like it holds a credential.");
    assert.equal(weakestSaid(of), "3 of 340 calls went through unchecked.");
    assert.equal(weakestSaid({ ...of, meter: fullMeter({ score: null }) }), null);
  });

  it("grades each version it knows", () => {
    assert.equal(gradeOf(fullMeter(), "v2", words), "2 of 5");
    assert.equal(gradeOf(fullMeter(), "v1", words), "no rating");
    assert.equal(gradeOf(fullMeter(), "v0", words), null);
  });

  it("says how long in seconds, minutes or hours", () => {
    const [tool] = fullMeter().tools;
    assert.ok(tool);
    const lasting = (totalMs: number) =>
      toolSaid({ ...tool, totalMs, acted: 0 }, of).split(" · ")[2];
    assert.equal(lasting(9_000), "9 s");
    assert.equal(lasting(65_000), "1 min 5 sec");
    assert.equal(lasting(120_000), "2 min");
    assert.equal(lasting(3_600_000), "1 hr");
    assert.equal(lasting(3_725_000), "1 hr 2 min");
  });

  it("lists what it has done since its first call", () => {
    assert.deepEqual(factsSaid(of), [
      "328 calls",
      "2 stopped",
      "1 hr 2 min added to your agents",
    ]);
    assert.equal(sinceSaid(fullMeter(), words), "since Jun 1");
    const [slowest] = fullMeter().slowest;
    assert.ok(slowest);
    assert.match(slowSaid(slowest, of), /^12 s · No tool · .+ · stopped it$/);
  });
});
