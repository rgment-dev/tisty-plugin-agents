import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { toneOf } from "../../src/ui/pill.ts";
import {
  isUnfitForAll,
  pausable,
  readsAsMemory,
  theirsOf,
  worstOf,
} from "../../src/core/standing.ts";
import { doc, place } from "../samples.ts";

const standing = (...kinds: readonly string[]) =>
  worstOf(kinds.map((kind) => place({ state: { kind } as ReturnType<typeof place>["state"] })));

describe("how the file that stands worst stands", () => {
  it("is nothing where no file is", () => {
    assert.equal(worstOf([]), null);
  });

  for (const [kinds, worst] of [
    [["synced", "both", "outside"], "both"],
    [["pending", "outside", "unproven"], "outside"],
    [["held", "unproven"], "unproven"],
    [["off", "unled", "held"], "held"],
    [["broken", "unled"], "unled"],
    [["linked", "unreadable", "broken"], "broken"],
    [["empty", "off", "no-consent"], "no-consent"],
    [["synced", "pending", "empty"], "empty"],
    [["synced", "pending"], "pending"],
  ] as const)
    it(`is ${worst} among ${kinds.join(", ")}`, () => {
      assert.equal(standing(...kinds), worst);
      assert.equal(standing(...[...kinds].reverse()), worst);
    });
});

describe("what a document is to whoever reads it", () => {
  for (const [kind, name, isMemory] of [
    ["memory", "demo.md", true],
    ["rule", "tisty-memory.md", true],
    ["rule", "rules/tisty-memory.instructions.md", true],
    ["rule", "not-tisty-memory.md", false],
    ["rule", "style.md", false],
    ["skill", "tisty-memory.md", false],
  ] as const)
    it(`${isMemory ? "reads" : "does not read"} a ${kind} named ${name} as a memory`, () => {
      assert.equal(readsAsMemory({ kind, name }), isMemory);
    });

  for (const [over, isUnfit] of [
    [{ name: "code-style.md" }, false],
    [{ name: `${"a".repeat(64)}.md` }, false],
    [{ name: `${"a".repeat(65)}.md` }, true],
    [{ name: "Code Style.md" }, true],
    [{ name: "style.txt" }, true],
    [{ name: "Bad Name.md", level: "claude" }, false],
    [{ name: "Bad Name.md", kind: "memory" }, false],
  ] as const)
    it(`${isUnfit ? "cannot" : "can"} write for all ${JSON.stringify(over)}`, () => {
      assert.equal(isUnfitForAll(doc(over)), isUnfit);
    });
});

describe("the assistants that can be paused from a document", () => {
  const off = { kind: "off" } as const;
  const codex = { agent: "codex", name: "Codex" };

  it("are the ones with a file, unless the folder is off or the file not allowed", () => {
    const claude = { agent: "claude", name: "Claude Code" };
    assert.deepEqual(pausable(doc({ places: [place(claude)] })), [{ ...claude, isOff: false }]);
    assert.deepEqual(pausable(doc({ places: [place(claude)], folderOff: true })), []);
    assert.deepEqual(pausable(doc({ places: [place(claude)], kind: "skill" })), []);
    assert.deepEqual(pausable(doc({ places: [place({ state: { kind: "no-consent" } })] })), []);
  });

  it("are told once each, however many of its files it writes", () => {
    const [one, two] = [place({ ...codex, path: "a" }), place({ ...codex, path: "b", state: off })];
    assert.deepEqual(pausable(doc({ places: [one, one] })), [{ ...codex, isOff: false }]);
    assert.deepEqual(pausable(doc({ places: [one, two] })), [{ ...codex, isOff: true }]);
    assert.deepEqual(pausable(doc({ places: [two, one] })), [{ ...codex, isOff: true }]);
  });
});

describe("what an assistant already had where a skill would go", () => {
  const held = (path: string, unit: string) => place({ path, theirs: { unit, kept: false } });

  it("is nothing where nothing was there", () => {
    assert.deepEqual(theirsOf([]), []);
    assert.deepEqual(theirsOf([place()]), []);
  });

  it("is each one once, by the first file that stands there", () => {
    const places = [held("a/1", "a"), place(), held("a/2", "a"), held("b/1", "b")];
    assert.deepEqual(
      theirsOf(places).map(({ path }) => path),
      ["a/1", "b/1"],
    );
  });
});

describe("the hue of whom a file is for", () => {
  for (const [level, tone] of [
    ["global", "blue"],
    ["claude", "orange"],
    ["codex", "teal"],
    ["windsurf", "quiet"],
  ] as const)
    it(`is ${tone} for ${level}`, () => assert.equal(toneOf(level), tone));
});
