import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type Answering, linesOf } from "../../src/core/hook-answers.ts";
import { hookAgents } from "../../src/core/assistants.ts";

const GUARD: Answering = { name: "guard.sh", event: "before-tool", timeoutSeconds: 20, agents: ["claude-code"] };
const ownOf = (agent: string, event: Answering["event"]) => {
  const [line] = linesOf({ ...GUARD, event, agents: [agent] });
  return { line, rows: line.answers?.at(-1)?.rows ?? [] };
};
const outputOf = (agent: string, event: Answering["event"], on: number | string) =>
  ownOf(agent, event).rows.find((one) => one.on === on)?.output?.text;

describe("what a hook answers each program", () => {
  it("has one line for each, called as Tisty calls its own", () => {
    const lines = linesOf({ ...GUARD, agents: ["cursor", "copilot@work", "claude-code", "copilot"] });
    assert.deepStrictEqual(lines.map(({ line }) => line), ["claude-code", "copilot", "cursor"]);
    assert.deepStrictEqual(lines.map(({ about }) => about), ["tool_name", "toolName", "tool_name"]);
    assert.deepStrictEqual(lines[1].vars, { TISTY_HOOK_EVENT: "before-tool", TISTY_HOOK_AGENT: "copilot" });
    assert.equal(ownOf("antigravity", "before-tool").line.about, undefined);
    assert.equal(ownOf("claude-code", "stop").line.about, undefined);
  });

  it("stops a call with the reason the script gave, word by word as Tisty wrote it", () => {
    const whole = (said: string) => `{"hookSpecificOutput":{"hookEventName":"PreToolUse",${said}}}`;
    const denied = whole('"permissionDecision":"deny","permissionDecisionReason":"{{errors:json}}"');
    assert.deepStrictEqual(Object.fromEntries(hookAgents.map((one) => [one, outputOf(one, "before-tool", 2)])), {
      "claude-code": denied,
      codex: denied,
      qwen: denied,
      factory: denied,
      cursor: '{"agent_message":"{{errors:json}}","permission":"deny"}',
      copilot: '{"permissionDecision":"deny","permissionDecisionReason":"{{errors:json}}"}',
      antigravity: '{"decision":"deny","reason":"{{errors:json}}"}',
      "gemini-cli": '{"decision":"deny","reason":"{{errors:json}}"}',
      devin: '{"decision":"block","reason":"{{errors:json}}"}',
    });
  });

  it("hands a turn back, and not twice over", () => {
    const row = ownOf("claude-code", "stop").rows[1];
    assert.equal(row.output?.silent, "The hook guard.sh handed this turn back.");
    assert.deepStrictEqual([row.stops, row.repeat?.times, row.repeat?.told], [true, "not-twice", "stop_hook_active"]);
  });

  it("stops nothing where there is nothing to stop", () => {
    for (const event of ["start", "prompt", "after-tool"] as const) {
      const [, row] = ownOf("claude-code", event).rows;
      assert.deepStrictEqual(row, { on: 2, code: 0, output: { text: "" }, errors: { text: "" } });
    }
  });

  it("says it did not look only to those that hear it", () => {
    const hears = (event: Answering["event"]) =>
      hookAgents.filter((one) => outputOf(one, event, "not-run")).sort();
    assert.deepStrictEqual(hears("before-tool"), ["claude-code"]);
    assert.deepStrictEqual(hears("after-tool"), ["claude-code", "devin"]);
    assert.deepStrictEqual(hears("start"), [...hookAgents].sort());
    assert.deepStrictEqual(hears("stop"), []);
    assert.equal(ownOf("codex", "before-tool").rows[4].repeat, undefined);
    assert.equal(ownOf("codex", "start").rows[4].repeat?.times, "once");
  });

  it("answers Cursor and Devin in their own shape when they run what is Claude Code's", () => {
    const [inCursor, inDevin] = linesOf(GUARD)[0].answers ?? [];
    assert.match(inCursor.rows?.[1].output?.text ?? "", /agent_message/);
    assert.match(inDevin.rows?.[1].output?.text ?? "", /"decision":"block"/);
    const [silent] = linesOf({ ...GUARD, agents: ["claude-code", "cursor"] })[0].answers ?? [];
    assert.equal(silent.rows, undefined);
  });
});
