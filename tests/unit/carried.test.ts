import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FieldsRead } from "tisty-api";
import { carriedIn, isKnown, levelNamed, weightOf } from "../../src/core/carried.ts";
import { carriedOf } from "../mirrored.ts";
import { doc, skillDoc } from "../shown.ts";

const of = (agent: FieldsRead[string], body = "Use tabs\n", wordsFields: FieldsRead | null = null) =>
  carriedIn({ body: `---\nagent: x\n---\n${body}`, fields: { agent }, wordsFields, print: "p" });

describe("what a document carries", () => {
  it("is told by its address and its marks", () => {
    const told = of(["claude/rule/rules/style.md", "crlf", "on-{computer}"]);
    assert.deepEqual(
      [told?.kind, told?.level, told?.name, told?.address, told?.flags, told?.isMarked, told?.isCode],
      ["rule", "claude", "rules/style.md", "claude/rule/rules/style.md", ["crlf"], true, false],
    );
  });

  it("is of the shared folder when it is a skill of the first that reads it", () => {
    assert.equal(of("codex/skill/tidy/SKILL.md")?.level, "shared");
    assert.equal(of("codex/rule/AGENTS.md")?.level, "codex");
  });

  for (const [what, agent] of [
    ["no address", "claude"],
    ["a kind that is none", "claude/note/style.md"],
    ["a name that leaves the folder", "claude/rule/../style.md"],
    ["a mark that is none", ["claude/rule/style.md", "odd"]],
    ["a hook that is not for all", "claude/hook/guard.sh"],
  ] as const)
    it(`is nothing with ${what}`, () => {
      assert.equal(of(typeof agent === "string" ? agent : [...agent]), null);
    });

  it("is nothing without a header", () => {
    assert.equal(carriedIn({ body: "", fields: null, wordsFields: null, print: null }), null);
  });

  for (const [agent, body, words, label] of [
    ["claude/rule/style.md", "# The **style**\n", null, "The style"],
    ["claude/rule/style.md", "```\n# not this\n```\n## This\n", null, "This"],
    ["claude/rule/style.md", "Use tabs\n", null, "style.md"],
    ["global/hook/guard.sh", "# not a heading\n", null, "guard.sh"],
    ["claude/skill/tidy/SKILL.md", "# Else\n", { name: "Tidy up" }, "Tidy up"],
    ["claude/skill/tidy/SKILL.md", "# Else\n", null, "tidy"],
  ] as const)
    it(`is called ${label} by what ${agent} says`, () => {
      assert.equal(of(agent, body, words)?.label, label);
    });

  it("tells the header of its own words, and as written where it cannot be read", () => {
    const own = (body: string, fields: FieldsRead | null) => of("claude/rule/style.md", body, fields)?.own;
    assert.deepEqual(own("---\ndescription: Tabs\npaths: src\n---\nUse tabs\n", { description: "Tabs", paths: ["src", "app"] }), {
      about: "Tabs",
      fields: [{ name: "paths", value: "src, app" }],
      raw: null,
    });
    assert.deepEqual(own("---\n: odd\n---\nUse tabs\n", null), { about: null, fields: [], raw: ": odd" });
    assert.deepEqual(own("Use tabs\n", null), { about: null, fields: [], raw: null });
  });

  it("is of an assistant this version knows, or not", () => {
    assert.deepEqual(["global", "shared", "claude", "later"].map((level) => isKnown({ level })), [true, true, true, false]);
    assert.deepEqual(["global", "shared", "claude"].map((level) => levelNamed({ level })), [null, null, "Claude"]);
  });
});

describe("how much its file weighs", () => {
  for (const [what, flags, top, bytes] of [
    ["its words alone", [], "", 9],
    ["with what goes at its top", [], "1234", 13],
    ["with the ends of line of Windows", ["crlf"], "", 10],
    ["with no end of line at its end", ["open-end"], "", 8],
    ["with its mark at the start", ["bom"], "", 12],
  ] as const)
    it(`is ${what}`, () => {
      assert.equal(weightOf("---\nagent: claude/rule/style.md\n---\nUse tabs\n", flags, top), bytes);
    });
});

describe("the document of a test", () => {
  it("is carried as the card reads it", () => {
    assert.equal(carriedOf(doc()).address, "global/rule/style.md");
    assert.equal(carriedOf(skillDoc()).kind, "skill");
  });
});
