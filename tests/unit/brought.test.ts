import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { broughtText, NotBrought } from "../../src/core/brought.ts";
import type { ToBring } from "../../src/core/spots.ts";

const rule = (name = "CLAUDE.md"): ToBring => ({ place: "claude", file: name, level: "claude", kind: "rule", name });
const part = (name: string): ToBring => ({ ...rule(`tidy/${name}`), kind: "skill" });
const text = (one: ToBring, said: string) => broughtText(one, new TextEncoder().encode(said));
const agentOf = (said: string) => /^agent: (.*)$/m.exec(text(rule(), said))?.[1];

describe("the document a file becomes", () => {
  it("is for this computer and says the same", () => {
    assert.equal(
      text(rule(), "Be brief\n"),
      "---\nagent: [claude/rule/CLAUDE.md, on-{computer}]\ntitle: claude · CLAUDE.md\n---\nBe brief\n",
    );
  });

  for (const [said, marks] of [
    ["a\r\nb\r\n", "crlf, "],
    ["a\r\nb\n", "as-is, "],
    ["a\rb\n", "as-is, "],
    ["\u{feff}a\n", "bom, "],
    ["a\r\nb", "crlf, open-end, "],
    ["", ""],
  ] as const)
    it(`says how ${JSON.stringify(said)} is written`, () => {
      assert.equal(agentOf(said), `[claude/rule/CLAUDE.md, ${marks}on-{computer}]`);
    });

  for (const [name, said, body] of [
    ["run.py", "print(1)\n", "```py\nprint(1)\n```\n"],
    ["run.py", "print(1)", "```py\nprint(1)\n```\n"],
    ["Makefile", "all:\n", "```text\nall:\n```\n"],
    ["doc.txt", "```\na\n```\n", "````txt\n```\na\n```\n````\n"],
    ["more.md", "a\n", "a\n"],
  ] as const)
    it(`holds ${name} as ${JSON.stringify(body)}`, () => {
      assert.ok(text(part(name), said).endsWith(`---\n${body}`));
    });

  it("is none when it is no text, or its name does not fit", () => {
    const why = (kept: NotBrought["why"]) => (thrown: unknown) => thrown instanceof NotBrought && thrown.why === kept;
    assert.throws(() => broughtText(rule(), new Uint8Array([0xff, 0xfe, 0])), why("not-text"));
    for (const name of ["rules/a: b.md", "rules/a#.md", "rules//a.md", " a.md"])
      assert.throws(() => text(rule(name), ""), why("name"), name);
  });
});
