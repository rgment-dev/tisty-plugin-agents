import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  copiedTo,
  copyOf,
  newHookText,
  newRuleText,
  newSkillText,
  NotCopied,
  ruleNamed,
  skillsMoved,
  Taken,
  TooMany,
} from "../../src/core/founded.ts";
import { row } from "../samples.ts";

const rule = (level: string, name: string, everyone = true) =>
  row(`${level}-${name}-${everyone}`, { level, name, everyone });
const file = (id: string, level: string, name: string, everyone = true) =>
  row(id, { kind: "skill", level, name, skill: name.split("/")[0], everyone });

describe("the name of a new rule", () => {
  for (const [level, there, name] of [
    ["global", [], "rule.md"],
    ["global", ["Rule.md"], "rule-2.md"],
    ["claude", [], "CLAUDE.md"],
    ["claude", ["CLAUDE.md"], "rules/rule.md"],
    ["claude", ["CLAUDE.md", "rules/rule.md"], "rules/rule-2.md"],
    ["copilot", ["copilot-instructions.md"], "instructions/rule.instructions.md"],
    ["codex", [], "AGENTS.md"],
    ["codex", ["AGENTS.md"], null],
    ["gemini", [], "tisty-rules.md"],
    ["cursor", [], null],
    ["other", [], null],
  ] as const)
    it(`is ${name} for ${level} beside ${there.join(", ") || "none"}`, () => {
      assert.equal(ruleNamed(level, there.map((one) => rule(level, one))), name);
    });

  it("is not taken by that of one computer where the assistant reads a single file, and is where it reads a folder", () => {
    assert.equal(ruleNamed("codex", [rule("codex", "AGENTS.md", false)]), "AGENTS.md");
    assert.equal(ruleNamed("claude", [rule("claude", "CLAUDE.md", false)]), "rules/rule.md");
  });

  it("goes in its header, with nothing under it", () => {
    assert.equal(
      newRuleText("claude", []),
      "---\nagent: claude/rule/CLAUDE.md\ntitle: claude · CLAUDE.md\n---\n",
    );
    assert.equal(newRuleText("cursor", []), null);
  });
});

describe("the words of a new skill", () => {
  const asked = { name: "sweep", about: "Sweeps up", to: "global" } as const;

  it("say whom it is for, and what it does where the assistants read it", () => {
    assert.equal(
      newSkillText(asked, true, []),
      "---\nagent: global/skill/sweep/SKILL.md\ntitle: global · sweep/SKILL.md\n---\n---\nname: sweep\ndescription: Sweeps up\n---\n",
    );
  });

  it("name this computer when it is for it alone, and the shared folder as Tisty does", () => {
    const text = newSkillText({ ...asked, to: "shared" }, false, []) ?? "";
    assert.equal(text.split("\n")[1], "agent: [codex/skill/sweep/SKILL.md, on-{computer}]");
  });

  for (const [about, said] of [
    ["Use it: always", "'Use it: always'"],
    ["It's #1", "'It''s #1'"],
    ["yes", "'yes'"],
    ["2 things", "'2 things'"],
    ["one\n  two", "one two"],
    ["Órdenes claras", "Órdenes claras"],
  ])
    it(`write ${JSON.stringify(about)} so that it is read as it is`, () => {
      assert.ok(newSkillText({ ...asked, about }, true, [])?.includes(`\ndescription: ${said}\n`));
    });

  it("are none when one it would be beside is called so, whomever that one is for", () => {
    assert.equal(newSkillText(asked, true, [file("a", "claude", "Sweep/SKILL.md")]), null);
  });
});

describe("the words of a new hook", () => {
  const asked = {
    name: "guard.sh",
    event: "before-tool",
    tools: "shell",
    timeoutSeconds: 10,
    agents: ["claude-code", "codex"],
    everyone: true,
  } as const;

  it("say when it runs, and let every call through", () => {
    assert.equal(
      newHookText(asked, []),
      "---\nagent: global/hook/guard.sh\ntitle: guard.sh\nhook-event: before-tool\nhook-tools: shell\nhook-timeout: 10\nhook-agents: [claude-code, codex]\n---\n```sh\n#!/bin/sh\nexit 0\n```\n",
    );
    assert.ok(newHookText({ ...asked, everyone: false }, [])?.includes("[global/hook/guard.sh, on-{computer}]"));
  });

  it("are none for a name that is taken", () => {
    const taken = row("h", { kind: "hook", name: "guard.sh" });
    assert.equal(newHookText(asked, [taken]), null);
  });
});

describe("where a rule is copied", () => {
  const body = "---\nagent: global/rule/style.md\n---\nUse tabs\r\n\r\nNo spaces\n";
  const main = rule("codex", "AGENTS.md");

  it("is the rule for all that assistant has, or none", () => {
    assert.equal(copiedTo("codex", [main]), main.id);
    assert.equal(copiedTo("codex", []), null);
  });

  it("is the one of this computer before the one for all", () => {
    const mine = rule("codex", "AGENTS.md", false);
    assert.equal(copiedTo("codex", [main, mine]), mine.id);
    assert.equal(copiedTo("cursor", [main]), null);
  });

  it("is its end, with the words alone", () => {
    const into = { doc: "x", body: "---\nagent: codex/rule/AGENTS.md\n---\nMine\n" };
    assert.deepEqual(copyOf(body, "codex", [main], into), { doc: "x", text: "Use tabs\n\nNo spaces" });
  });

  it("is a new document where there is none", () => {
    assert.deepEqual(copyOf(body, "codex", [], null), {
      doc: null,
      text: "---\nagent: codex/rule/AGENTS.md\ntitle: codex · AGENTS.md\n---\nUse tabs\n\nNo spaces\n",
    });
  });

  it("is nowhere when it is there already or says nothing", () => {
    const held = "---\nagent: codex/rule/AGENTS.md\n---\nMine\n\nUse tabs\n\nNo spaces\n\nMore\n";
    assert.deepEqual(copyOf(body, "codex", [main], { doc: "x", body: held }), new NotCopied("there", "codex"));
    assert.deepEqual(copyOf("---\nagent: global/rule/a.md\n---\n \n", "codex", [], null), new NotCopied("empty", "codex"));
    assert.equal(copyOf(body, "cursor", [], null), null);
  });

  it("is still its end when it only holds part of a line of it", () => {
    const near = "---\nagent: codex/rule/AGENTS.md\n---\nUse tabs\n\nNo spaces, ever\n";
    assert.ok(copyOf(body, "codex", [main], { doc: "x", body: near }));
  });
});

describe("the files of a skill that changes whom it is for", () => {
  const all = [file("head", "shared", "tidy/SKILL.md"), file("more", "shared", "tidy/more/a.md"), file("other", "shared", "plan/SKILL.md")];

  it("are all of them, each with its name", () => {
    assert.deepEqual(skillsMoved(["head"], "claude", all), [
      { id: "head", address: "claude/skill/tidy/SKILL.md" },
      { id: "more", address: "claude/skill/tidy/more/a.md" },
    ]);
    assert.equal(skillsMoved(["head", "other"], "global", all).length, 3);
    const given = [file("g", "global", "tidy/SKILL.md")];
    assert.equal(skillsMoved(["g"], "shared", given)[0]?.address, "codex/skill/tidy/SKILL.md");
  });

  it("are none when it is for them already or is not there, and leave out the one of another computer", () => {
    assert.deepEqual(skillsMoved(["head", "gone"], "shared", all), []);
    const mine = file("mine", "shared", "tidy/SKILL.md", false);
    assert.deepEqual(skillsMoved(["mine"], "claude", [...all, mine]).map(({ id }) => id), ["mine"]);
  });

  it("are not told when another for others is called so, in capitals or not", () => {
    assert.throws(() => skillsMoved(["head"], "global", [...all, file("twin", "claude", "Tidy/SKILL.md")]), Taken);
  });

  it("are as many whole skills as go at once, and none when the first is already too big", () => {
    const big = Array.from({ length: 201 }, (_, at) => file(`b${at}`, "claude", `big/${at}.md`));
    const fits = Array.from({ length: 198 }, (_, at) => file(`f${at}`, "shared", `fits/${at}.md`));
    assert.throws(() => skillsMoved(["b0"], "global", big), TooMany);
    const moved = skillsMoved(["b0", "f0", "head", "other"], "global", [...big, ...fits, ...all]);
    assert.equal(moved.length, 200);
    assert.ok(moved.every(({ id }) => id !== "b0" && id !== "other"));
  });
});
