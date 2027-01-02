import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FieldsRead } from "tisty-api";
import { folderFor, foldersAsked, isWhole, linkFor, mirrorsOf, printOf, scriptNamed, scriptOf, type Whole } from "../../src/core/hook-links.ts";
import { hookSaid, NOTHING, runnable, wholeSaid } from "../hooked.ts";

const keysOf = (hook: Whole, agent: string, distro: string | null = null, places = NOTHING.places) =>
  linkFor(hook, agent, distro, { places, isWindows: false }).map(({ key }) => key);

describe("what a document says of its hook", () => {
  it("is read whole or not at all", () => {
    const { trigger } = hookSaid();
    assert.deepEqual(trigger, { event: "before-tool", tools: "shell", timeoutSeconds: 10, agents: ["claude-code", "cursor"] });
    const wrong: readonly FieldsRead[] = [
      { "hook-event": "later" },
      { "hook-event": "start" },
      { "hook-timeout": "0" },
      { "hook-timeout": "1e2" },
      { "hook-agents": ["Claude Code"] },
      { "hook-agents": [] },
      { "hook-more": "x" },
      { "hook-tools": ["shell", "write"] },
    ];
    for (const one of wrong) assert.equal(hookSaid(one).trigger, null, JSON.stringify(one));
  });

  it("is not one Tisty would take with a name it does not allow", () => {
    assert.deepEqual(["guard.sh", "Guard.sh", "guard.rb", ".sh"].map((name) => isWhole(hookSaid({}, undefined, name))), [true, false, false, false]);
  });
});

describe("the script of a hook", () => {
  it("keeps its own name here and takes another in each distro", () => {
    assert.equal(scriptNamed("guard.sh", null), "guard.sh");
    assert.equal(scriptNamed("guard.sh", "Ubuntu-24_04"), "wsl.ubuntu-24_04.guard.sh");
    const long = [scriptNamed("guard.sh", "Ubuntu-24.04"), scriptNamed(`${"a".repeat(55)}.sh`, "Ubuntu")];
    for (const one of long) assert.match(one, /^wsl\.[0-9a-f]{16}\..*\.sh$/);
    assert.ok(long.every((one) => one.length <= 64));
  });

  it("is another once what runs changes, and not for the words that only tell of it", () => {
    const print = printOf(wholeSaid(), null);
    assert.equal(printOf(wholeSaid(), null), print);
    const others = [wholeSaid({}, "exit 1\n"), wholeSaid({ "hook-timeout": "20" }), wholeSaid({ "hook-agents": ["cursor"] })];
    for (const one of others) assert.notEqual(printOf(one, null), print);
    assert.equal(scriptOf(wholeSaid(), null).where, "caller");
  });
});

describe("the line of a hook", () => {
  it("goes to the file of each assistant as something the plugin keeps of its own", () => {
    const [link] = linkFor(wholeSaid(), "claude-code", null, NOTHING);
    assert.equal(link.key, "claude-code-hook-guard.sh");
    const { from, to, way } = link.mirror;
    assert.deepEqual([from, way], [{ things: [{ own: link.key }] }, "out"]);
    assert.deepEqual(to?.map(({ place, path, part }) => ({ place, path, part })), [
      { place: "claude", path: "settings.json", part: { kind: "item", at: "hooks.PreToolUse" } },
    ]);
  });

  it("brings the version its file needs", () => {
    assert.deepEqual(keysOf(wholeSaid(), "cursor"), ["hooks-version-cursor", "cursor-hook-guard.sh"]);
  });

  it("goes nowhere without a folder of that assistant where programs may run", () => {
    const off = [runnable("claude", { uses: ["out", "obeyed"] }), runnable("claude", { state: "missing" }), runnable("claude", { distro: "Ubuntu" })];
    for (const one of off) assert.deepEqual(keysOf(wholeSaid(), "claude-code", null, [one]), []);
    assert.deepEqual(keysOf(wholeSaid(), "claude-code", "Ubuntu", off), ["claude-code-hook-wsl.ubuntu.guard.sh"]);
  });

  it("finds the folder of each Copilot by how it is called", () => {
    const places = [
      runnable("copilot"),
      runnable("x1", { suggested: "copilot-other", title: ".copilot-Work" }),
      runnable("x2", { suggested: "copilot-other-low", title: ".copilot_my_home" }),
    ];
    const placed = ["copilot", "copilot@work", "copilot@my-home", "copilot@none"].map((one) => folderFor(one, null, places)?.place);
    assert.deepEqual(placed, ["copilot", "x1", "x2", undefined]);
  });

  it("is found again by the script it calls, whoever reads it", () => {
    const names = ["claude-code-hook-guard.sh", "copilot_40work-hook-guard.sh", "claude-code-hook-wsl.ubuntu.guard.sh", "claude-code-hook-my-hook-guard.sh", "all-rules"];
    assert.deepEqual(mirrorsOf("guard.sh", names), names.slice(0, 2));
    assert.deepEqual(mirrorsOf("my-hook-guard.sh", names), [names[3]]);
  });

  it("asks only for the folders of its assistants", () => {
    const asked = foldersAsked(["claude-code", "qwen"], false);
    assert.deepEqual([asked.uses, asked.suggest.map(({ place }) => place)], [["out", "runnable"], ["claude", "qwen"]]);
  });
});
