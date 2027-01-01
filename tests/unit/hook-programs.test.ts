import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { type HookAsked, type HookPut, hookPut } from "../../src/core/hook-programs.ts";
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

const PARTS: Readonly<Record<string, string>> = { '"{program}"': "program", '"{args}"': "args", "{line}": "line" };

/** What Tisty writes where the item names a line: as the file wants it, apart or inside more words. */
function called({ at, item, calls }: HookPut, agent: string, system: Written["system"]) {
  const program = PROGRAM[system];
  const args = ["run-hook", "--name", calls[0].script, "--agent", agent];
  const isWindows = system === "windows";
  const quoted = {
    cmd: `"${program}"`,
    powershell: `& '${program}'`,
    sh: `'${program}'`,
  }[isWindows ? (calls[0].windows ?? "sh") : "sh"];
  const line = `${quoted} ${args.join(" ")}`;
  const given: Record<string, string> = {
    program: JSON.stringify(program),
    args: JSON.stringify(args),
    line: JSON.stringify(line).slice(1, -1),
  };
  const text = Object.entries(PARTS).reduce((all, [one, what]) => all.replace(one, () => given[what]), JSON.stringify(item));
  return { at, item: JSON.parse(text) };
}
const put = (agent: string, hook: HookAsked, isWindows = false) =>
  hookPut(agent, hook, { script: hook.name, isWindows });

describe("a hook as each program takes it", () => {
  for (const system of ["windows", "unix"] as const)
    for (const agent of AGENTS)
      it(`is what 1.61.1 wrote for ${agent} on ${system}`, () => {
        for (const hook of HOOKS) {
          const was = WRITTEN.filter(
            (one) => one.system === system && one.agent === agent && one.name === hook.name,
          );
          assert.equal(was.length, 1, hook.name);
          const one = put(agent, hook, system === "windows");
          assert.ok(one);
          assert.deepStrictEqual(called(one, agent, system), { at: was[0].at, item: was[0].item });
        }
      });

  it("goes nowhere in a program without its moment or its tools", () => {
    const missing = AGENTS.flatMap((agent) =>
      HOOK_EVENTS.flatMap((event) =>
        HOOK_TOOLS.filter(
          (tools) =>
            !put(agent, { ...HOOKS[0], event, tools }),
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
    assert.equal(put("nobody", HOOKS[0]), null);
  });

  it("is the same in another home of Copilot", () => {
    assert.deepStrictEqual(put("copilot@work", HOOKS[0]), put("copilot", HOOKS[0]));
  });

  it("names the line of its program in the script it was approved as", () => {
    const [call] = put("codex", HOOKS[0])?.calls ?? [];
    assert.deepStrictEqual(call, { instead: "{line}", script: "guard.sh", line: "codex", windows: "cmd" });
    assert.deepStrictEqual(
      put("claude-code", HOOKS[0])?.calls.map((one) => one.instead),
      ["{program}", "{args}"],
    );
  });

  it("says a version only where the file needs one", () => {
    assert.deepStrictEqual(AGENTS.filter((one) => put(one, HOOKS[1])?.version).sort(), ["copilot", "cursor"]);
  });
});
