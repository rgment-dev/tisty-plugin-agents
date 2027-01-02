import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { overrideIn } from "../../src/core/droid-hooks.ts";
import { linksOf, missedBy, seatsOf } from "../../src/core/hook-seats.ts";
import { headed, NOTHING, registered, runnable, wholeSaid } from "../hooked.ts";

const MOMENT = "PreToolUse";
const THEIRS = { hooks: [{ type: "command", command: "say hi" }] };
const OURS = { hooks: [{ type: "command", command: "tisty script agents:guard.sh:factory" }] };
const FILES = { hooks: null, settings: null, isOld: false };
const whyIn = (over: Partial<typeof FILES | Record<string, unknown>>) => overrideIn({ ...FILES, ...over }, MOMENT)?.why ?? null;

describe("the person's own hooks in Droid", () => {
  it("would be overridden when they are in its settings, and not in the file Tisty writes too", () => {
    const settings = { hooks: { [MOMENT]: [THEIRS] } };
    assert.equal(whyIn({ settings }), "settings");
    assert.equal(whyIn({ settings, hooks: { [MOMENT]: [OURS] } }), "settings");
    assert.equal(whyIn({ settings, hooks: { [MOMENT]: [THEIRS] } }), null);
    assert.equal(whyIn({ settings: { hooks: { Stop: [THEIRS], [MOMENT]: [OURS] } } }), null);
  });

  it("would be overridden when only the file of before has them", () => {
    assert.equal(whyIn({ isOld: true }), "legacy");
    assert.equal(whyIn({ isOld: true, hooks: {} }), null);
  });

  it("are told to be off by an empty list", () => {
    assert.equal(whyIn({ hooks: { [MOMENT]: [] } }), "emptied");
    assert.equal(whyIn({ hooks: { Stop: [] } }), null);
  });

  it("are not taken for none while they cannot be read", () => {
    assert.equal(overrideIn(null, MOMENT)?.why, "unread");
  });

  it("keep a hook out of Droid alone", () => {
    const hook = wholeSaid(headed({ "hook-agents": ["claude-code", "factory"] }));
    const droid = new Map([["factory", { ...FILES, isOld: true }]]);
    const known = { ...NOTHING, places: [runnable("claude"), runnable("factory")], droid };
    assert.deepEqual(linksOf(hook, null, known).map(({ key }) => key), ["claude-code-hook-guard.sh"]);
    const [seat] = seatsOf(hook, registered(hook, null, known), null);
    assert.ok(seat);
    assert.deepEqual(missedBy(seat).map(({ agent, state }) => [agent, state]), [["factory", "override"]]);
  });
});
