import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { type HookAsked, hookPut, type Run } from "../../src/core/hook-programs.ts";
import { HOOK_EVENTS, HOOK_TOOLS } from "../../src/core/trigger.ts";

interface Written {
  readonly system: "windows" | "unix";
  readonly agent: string;
  readonly name: string;
  readonly at: readonly string[];
  readonly item: unknown;
}

// Taken from the files Tisty 1.61.1 left in each program.
const WRITTEN: readonly Written[] = JSON.parse(
  readFileSync(join(import.meta.dirname, "..", "fixtures", "hooks-1.61.1.json"), "utf8"),
);
const HOOKS: readonly HookAsked[] = [
  { name: "guard.sh", event: "before-tool", tools: "shell", timeoutSeconds: 20 },
  { name: "hello.py", event: "start", tools: "any", timeoutSeconds: 20 },
  { name: "after.js", event: "after-tool", tools: "write", timeoutSeconds: 20 },
  { name: "bye.sh", event: "stop", tools: "any", timeoutSeconds: 20 },
];
const AGENTS = [...new Set(WRITTEN.map((one) => one.agent))];
const PROGRAM = {
  windows: "C:\\Program Files\\Tisty\\tisty.exe",
  unix: "/opt/Tisty App/tisty",
};

const runOf = (agent: string, name: string, system: Written["system"]): Run => ({
  program: PROGRAM[system],
  args: ["run-hook", "--name", name, "--agent", agent],
  isWindows: system === "windows",
});

describe("a hook as each program takes it", () => {
  for (const system of ["windows", "unix"] as const)
    for (const agent of AGENTS)
      it(`is what 1.61.1 wrote for ${agent} on ${system}`, () => {
        for (const hook of HOOKS) {
          const was = WRITTEN.filter(
            (one) => one.system === system && one.agent === agent && one.name === hook.name,
          );
          assert.equal(was.length, 1, hook.name);
          const put = hookPut(agent, hook, runOf(agent, hook.name, system));
          assert.deepStrictEqual(put, { at: was[0].at, item: was[0].item });
        }
      });

  it("goes nowhere in a program without its moment or its tools", () => {
    const missing = AGENTS.flatMap((agent) =>
      HOOK_EVENTS.flatMap((event) =>
        HOOK_TOOLS.filter(
          (tools) =>
            !hookPut(agent, { ...HOOKS[0], event, tools }, runOf(agent, "guard.sh", "unix")),
        ).map((tools) => `${agent} ${event} ${tools}`),
      ),
    );
    const every = (agent: string, event: string) =>
      HOOK_TOOLS.map((tools) => `${agent} ${event} ${tools}`);
    assert.deepStrictEqual(
      missing.sort(),
      [
        ...every("antigravity", "prompt"),
        ...HOOK_EVENTS.map((event) => `copilot ${event} mcp`),
      ].sort(),
    );
    assert.equal(hookPut("nobody", HOOKS[0], runOf("nobody", "guard.sh", "unix")), null);
  });

  it("is the same in another home of Copilot", () => {
    const run = runOf("copilot@work", "guard.sh", "unix");
    assert.deepStrictEqual(hookPut("copilot@work", HOOKS[0], run), hookPut("copilot", HOOKS[0], run));
  });

  it("keeps a quote of the path of Tisty inside its own", () => {
    const run = (isWindows: boolean): Run => ({ program: "a'b", args: ["x"], isWindows });
    const commandOf = (isWindows: boolean) =>
      hookPut("cursor", HOOKS[0], run(isWindows))?.item.command;
    assert.equal(commandOf(true), "& 'a''b' x");
    assert.equal(commandOf(false), "'a'\\''b' x");
  });
});
