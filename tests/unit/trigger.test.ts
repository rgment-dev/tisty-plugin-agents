import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hookAgents, hookAgentsIn } from "../../src/core/assistants.ts";
import {
  hookEndings,
  hookNameFits,
  SECONDS_AT_MOST,
  sameTrigger,
  settled,
  type Trigger,
  toChooseFrom,
  triggerFits,
} from "../../src/core/trigger.ts";

const trigger = (over: Partial<Trigger> = {}): Trigger => ({
  event: "before-tool",
  tools: "shell",
  timeoutSeconds: 10,
  agents: ["claude-code", "codex"],
  ...over,
});

describe("when a hook runs", () => {
  for (const [over, fits] of [
    [{}, true],
    [{ timeoutSeconds: 1 }, true],
    [{ timeoutSeconds: SECONDS_AT_MOST }, true],
    [{ timeoutSeconds: 0 }, false],
    [{ timeoutSeconds: SECONDS_AT_MOST + 1 }, false],
    [{ timeoutSeconds: 1.5 }, false],
    [{ timeoutSeconds: Number.NaN }, false],
    [{ agents: [] }, false],
  ] as const)
    it(`${fits ? "can" : "cannot"} be kept with ${JSON.stringify(over)}`, () => {
      assert.equal(triggerFits(trigger(over)), fits);
    });

  it("runs for any tool at a moment around none", () => {
    for (const event of ["start", "prompt", "stop"] as const)
      assert.equal(settled(trigger({ event })).tools, "any", event);
    for (const event of ["before-tool", "after-tool"] as const)
      assert.equal(settled(trigger({ event })).tools, "shell", event);
  });

  it("is the same whatever the order of its assistants", () => {
    const one = trigger();
    assert.equal(sameTrigger(one, trigger({ agents: ["codex", "claude-code"] })), true);
    assert.deepEqual(one.agents, ["claude-code", "codex"]);
  });

  for (const over of [
    { event: "after-tool" },
    { tools: "any" },
    { timeoutSeconds: 11 },
    { agents: ["codex"] },
    { agents: [] },
  ] as const)
    it(`is another with ${JSON.stringify(over)}`, () => {
      assert.equal(sameTrigger(trigger(), trigger(over)), false);
    });
});

describe("the assistants to choose from", () => {
  it("are those that run hooks, and the ones the hook names besides", () => {
    assert.deepEqual(toChooseFrom([]), hookAgents);
    assert.deepEqual(toChooseFrom(["codex", "other"]), [...hookAgents, "other"]);
  });

  it("are picked by the folders that were given", () => {
    const given = (...all: string[]) => hookAgentsIn(all.map((place) => ({ place })));
    assert.deepEqual(given("gemini", "claude", "agents"), ["claude-code", "gemini-cli"]);
    assert.deepEqual(given(), []);
  });
});

describe("the name of a hook", () => {
  for (const [name, fits] of [
    ["guard", true],
    ["a.b_c-d", true],
    ["_guard", true],
    ["a".repeat(60), true],
    ["a".repeat(61), false],
    ["", false],
    ["-guard", false],
    [".guard", false],
    ["guard.", false],
    ["Guard", false],
    ["my guard", false],
  ] as const)
    it(`${fits ? "fits" : "does not fit"}: «${name.slice(0, 12)}», ${name.length} long`, () => {
      assert.equal(hookNameFits(name), fits);
    });
});

describe("what a hook may be written in", () => {
  it("offers first what each system runs by itself, and the same on both", () => {
    assert.equal(hookEndings(true)[0], "sh");
    assert.equal(hookEndings(false)[0], "ps1");
    assert.deepEqual([...hookEndings(true)].sort(), [...hookEndings(false)].sort());
  });
});
