import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { broughtHook } from "../../src/core/brought.ts";
import { scriptOf } from "../../src/core/hook-command.ts";
import { foundIn, hookFolders, scriptIn, unseenIn, withScript } from "../../src/core/hook-found.ts";
import { runsIn } from "../../src/core/hook-runs.ts";
import { scriptIn as scriptOfBody } from "../../src/core/hook-script.ts";
import { readable, row } from "../agents.ts";

const grouped = (command: string, matcher?: string, over: object = {}) => ({
  ...(matcher !== undefined && { matcher }),
  hooks: [{ type: "command", command, ...over }],
});
const claude = (command: string, matcher?: string, over: object = {}) =>
  runsIn("claude-code", { hooks: { PreToolUse: [grouped(command, matcher, over)] } });
const one = (...asked: Parameters<typeof claude>) => foundIn(claude(...asked), true)[0];

describe("the script a command runs", () => {
  const home = (path: string) => ({ path, isFromHome: true });
  const reads = (isWindows: boolean, all: Readonly<Record<string, ReturnType<typeof scriptOf>>>) => {
    for (const [command, expected] of Object.entries(all)) assert.deepEqual(scriptOf(command, isWindows), expected, command);
  };

  it("is known from the person's folder on Windows, whoever writes it", () => {
    reads(true, {
      "~/.claude/hooks/a.sh": home(".claude/hooks/a.sh"),
      'bash "$HOME/.claude/hooks/a b.sh"': home(".claude/hooks/a b.sh"),
      "pwsh -NoProfile -ExecutionPolicy Bypass -File 'C:\\Users\\Ana\\.claude\\hooks\\a.ps1'": home(".claude/hooks/a.ps1"),
      '& "%USERPROFILE%\\x.ps1"': home("x.ps1"),
      "python.exe /c/Users/Ana/x.py": home("x.py"),
      "node D:\\tools\\x.js": { path: "D:/tools/x.js", isFromHome: false },
    });
  });

  it("is known from the person's folder elsewhere", () => {
    reads(false, {
      "/home/ana/.claude/a.sh": home(".claude/a.sh"),
      "python3 /Users/ana/x.py": home("x.py"),
      "/opt/x.sh": { path: "/opt/x.sh", isFromHome: false },
    });
  });

  it("is none when it runs something else, more than one thing or it cannot be told where", () => {
    reads(true, {
      "echo done": "inline",
      "a.sh && b.sh": "inline",
      "bash 'a.sh": "inline",
      "bash": "inline",
      "~/a.sh --fast": "arguments",
      "pwsh -Command x": "arguments",
      "bash ~/a.py": "extension",
      "node ~/a": "extension",
      "$CLAUDE_PROJECT_DIR/a.sh": "variable",
      "~/$X/a.sh": "variable",
      "hooks/a.sh": "variable",
    });
  });
});

describe("the hooks of the files of the assistants", () => {
  it("tells each at the moment Tisty calls so, with its time", () => {
    const found = one("~/.claude/a.sh", "PowerShell|Bash", { timeout: 9 });
    assert.deepEqual([found?.runs?.event, found?.runs?.tools, found?.timeoutSeconds, found?.unfit], ["before-tool", "shell", 9, null]);
    assert.equal(one("~/.claude/a.sh", "*")?.runs?.tools, "any");
    assert.equal(one("~/.claude/a.sh")?.timeoutSeconds, 60);
  });

  it("takes a list of the same names in any order, and bare names only from Claude", () => {
    assert.equal(one("~/a.sh", "NotebookEdit|Write|Edit|MultiEdit")?.unfit, one("~/a.sh", "Edit|MultiEdit|NotebookEdit|Write")?.unfit);
    const codex = (matcher: string) => foundIn(runsIn("codex", { hooks: { PreToolUse: [grouped("~/a.sh", matcher)] } }), true)[0]?.unfit;
    assert.equal(codex("Bash"), "matcher");
  });

  it("says what its matcher could be changed to, or that its moment is none", () => {
    const narrower = one("~/a.sh", "Write");
    assert.equal(narrower?.unfit, "narrower");
    assert.equal(narrower?.fits.length, 1);
    assert.equal(one("~/a.sh", "Read")?.unfit, "matcher");
    const [other] = foundIn(runsIn("claude-code", { hooks: { PreCompact: [grouped("~/a.sh")] } }), true);
    assert.equal(other?.unfit, "moment");
  });

  it("joins the assistants that run the same script at the same moment, for the longest time", () => {
    const qwen = runsIn("qwen", { hooks: { PreToolUse: [grouped("$HOME/a.sh", undefined, { timeout: 20_000 })] } });
    const all = foundIn([...claude("~/a.sh", undefined, { timeout: 5 }), ...qwen], true);
    assert.equal(all.length, 1);
    assert.deepEqual([all[0]?.agents, all[0]?.timeoutSeconds], [["claude-code", "qwen"], 20]);
  });

  it("reads the shapes of Copilot, Droid and Antigravity, and passes over what Tisty wrote", () => {
    const copilot = runsIn("copilot", { hooks: { preToolUse: [{ bash: "~/a.sh", timeoutSec: 7 }, { exec: "C:/x/tisty.exe", args: ["run-script", "agents:a.sh:copilot"] }] } });
    assert.deepEqual(copilot.map(({ command, seconds }) => [command, seconds]), [["~/a.sh", 7]]);
    assert.equal(runsIn("factory", { PreToolUse: [grouped("~/a.sh")] }).length, 1);
    const antigravity = runsIn("antigravity", { mine: { PreToolUse: [grouped("~/a.sh")] }, "tisty-b.sh": { PreToolUse: [grouped("~/b.sh")] } });
    assert.deepEqual(antigravity.map(({ at }) => at), [["mine", "PreToolUse"]]);
  });

  it("takes nothing of a file that says something else", () => {
    for (const file of [null, [], "x", { hooks: [] }, { hooks: { PreToolUse: {} } }, { hooks: { PreToolUse: [null, { hooks: "x" }] } }])
      assert.deepEqual(runsIn("claude-code", file), []);
  });
});

describe("where a script is", () => {
  const given = { ...readable("claude"), title: ".claude" };

  it("is in a folder given, unless that folder is not where it usually is", () => {
    const at = { path: ".claude/hooks/a.sh", isFromHome: true };
    assert.deepEqual(scriptIn(at, [given], true), { place: "claude", file: "hooks/a.sh" });
    assert.equal(scriptIn(at, [{ ...given, title: "elsewhere" }], true), null);
    assert.equal(scriptIn(at, [{ ...given, uses: ["out"] }], true), null);
    assert.equal(scriptIn({ path: ".claude/../a.sh", isFromHome: true }, [given], true), null);
    assert.equal(scriptIn({ path: "D:/a.sh", isFromHome: false }, [given], true), null);
  });

  it("is looked for in the folder nearest to it", () => {
    const all = [
      { ...readable("gemini"), title: ".gemini" },
      { ...readable("antigravity"), title: "config" },
    ];
    assert.deepEqual(scriptIn({ path: ".gemini/config/a.sh", isFromHome: true }, all, true), { place: "antigravity", file: "a.sh" });
  });

  it("leaves unseen the assistants whose folder was not given to be read", () => {
    assert.deepEqual(hookFolders([given]), [{ agent: "claude-code", place: "claude" }]);
    assert.equal(unseenIn([given]).includes("claude-code"), false);
    assert.equal(unseenIn([{ ...given, uses: ["out"] }]).includes("claude-code"), true);
  });
});

describe("a hook with its script", () => {
  const found = one("~/.claude/Guard.sh", "Bash|PowerShell");
  const withIt = (text: string, isCloned = false, rows: Parameters<typeof withScript>[2] = []) =>
    found && withScript(found, { text, isCloned }, rows);

  it("warns of what it came in, what it answers and what it looks for beside it", () => {
    assert.deepEqual(withIt("exit 0\n")?.warns, []);
    assert.deepEqual(withIt('echo \'{"decision":1}\'; . "$(dirname "$0")/b"', true)?.warns, ["third-party", "speaks", "beside"]);
  });

  it("is no use with the name of another, a name that does not fit or a script that cannot be read", () => {
    assert.equal(withIt("x", false, [row("1", { kind: "hook", name: "guard.sh" })])?.unfit, "name-taken");
    const spaced = one('bash "~/a b.sh"');
    assert.equal(spaced && withScript(spaced, { text: "x", isCloned: false }, []).unfit, "name-bad");
    assert.equal(found && withScript(found, "missing", []).unfit, "missing");
    assert.equal(found && withScript(found, null, []).unfit, null);
  });
});

describe("the document a script becomes", () => {
  const trigger = { event: "before-tool", tools: "shell", timeoutSeconds: 9, agents: ["claude-code"] } as const;

  for (const script of ["exit 0\n", "exit 0", "a\r\nb\r\n", "\ufeffexit 0\n", "```\n"])
    it(`gives back ${JSON.stringify(script)}`, () => {
      const text = broughtHook("guard.ps1", script, trigger);
      const [, top = "", body = ""] = /^---\n(.*?)\n---\n(.*)$/s.exec(text) ?? [];
      const agent = (/^agent: \[(.*)\]$/m.exec(top)?.[1] ?? "").split(", ");
      assert.equal(agent[0], "global/hook/guard.ps1");
      assert.equal(agent.at(-1), "on-{computer}");
      assert.match(top, /^hook-timeout: 9$/m);
      assert.equal(scriptOfBody(body, { flags: agent }), script);
    });
});
