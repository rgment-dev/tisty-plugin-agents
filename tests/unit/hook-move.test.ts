import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type HookMoving, type HookStep, stepsLeft } from "../../src/core/hook-move.ts";

const OLD: HookMoving = {
  wanted: ["claude-code", "codex", "cursor"],
  entries: { "claude-code": "before", codex: "before", cursor: "before" },
  isApprovedBefore: true,
  isApprovedNow: false,
};

const after = (hook: HookMoving, step: HookStep): HookMoving => {
  if (step.does === "approve") return { ...hook, isApprovedNow: true };
  if (step.does === "forget-before") return { ...hook, isApprovedBefore: false };
  return { ...hook, entries: { ...hook.entries, [step.program]: step.to } };
};

const runsIn = (hook: HookMoving, program: string): boolean => {
  const entry = hook.entries[program] ?? "none";
  return entry === "now" ? hook.isApprovedNow : entry === "before" && hook.isApprovedBefore;
};

/** The hook at each point where it could be cut, from the start to the end. */
const points = (hook: HookMoving): readonly HookMoving[] =>
  stepsLeft(hook).reduce<HookMoving[]>((all, step) => [...all, after(all[all.length - 1], step)], [
    hook,
  ]);

describe("a hook approved by an earlier Tisty that the person changes", () => {
  it("runs in each of its programs wherever it is cut", () => {
    const all = points(OLD);
    assert.equal(all.length, 6);
    for (const [at, hook] of all.entries())
      for (const program of OLD.wanted) assert.ok(runsIn(hook, program), `${program} after ${at}`);
  });

  it("goes on from any cut to the same end, and then nothing is left", () => {
    const end = points(OLD).at(-1);
    for (const hook of points(OLD)) assert.deepStrictEqual(points(hook).at(-1), end);
    assert.deepStrictEqual(end, {
      wanted: OLD.wanted,
      entries: { "claude-code": "now", codex: "now", cursor: "now" },
      isApprovedBefore: false,
      isApprovedNow: true,
    });
    assert.deepStrictEqual(stepsLeft(end as HookMoving), []);
  });

  it("only forgets the earlier yes when it was cut with every new entry in", () => {
    const cut: HookMoving = {
      ...OLD,
      entries: { "claude-code": "now", codex: "now", cursor: "now" },
      isApprovedNow: true,
    };
    assert.deepStrictEqual(stepsLeft(cut), [{ does: "forget-before" }]);
  });

  it("keeps the earlier yes while a program that could not be written still calls by it", () => {
    const steps = stepsLeft({ ...OLD, isApprovedNow: true });
    const stuck = steps
      .filter((step) => !(step.does === "swap" && step.program === "codex"))
      .filter((step) => step.does !== "forget-before")
      .reduce(after, { ...OLD, isApprovedNow: true });
    assert.deepStrictEqual(stepsLeft(stuck), [
      { does: "swap", program: "codex", to: "now" },
      { does: "forget-before" },
    ]);
    for (const program of OLD.wanted) assert.ok(runsIn(stuck, program), program);
  });

  it("changes no file until the person says yes to what it says now", () => {
    assert.deepStrictEqual(stepsLeft(OLD)[0], { does: "approve" });
  });

  it("leaves a program the person took out and enters the one they added", () => {
    const hook = { ...OLD, wanted: ["codex", "gemini-cli"] };
    const end = points(hook).at(-1);
    assert.deepStrictEqual(end?.entries, {
      "claude-code": "none",
      codex: "now",
      cursor: "none",
      "gemini-cli": "now",
    });
    for (const point of points(hook)) assert.ok(runsIn(point, "codex"));
  });

  it("has nothing to do for one that nobody approved", () => {
    const entries = { "claude-code": "none" } as const;
    assert.deepStrictEqual(stepsLeft({ ...OLD, entries, isApprovedBefore: false }), []);
  });
});
