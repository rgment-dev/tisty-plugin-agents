import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isUnfitForAll,
  mayPause,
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

  it("can pause a file unless the folder is off or the file not allowed", () => {
    assert.equal(mayPause(doc(), place()), true);
    assert.equal(mayPause(doc(), place({ state: { kind: "off" } })), true);
    assert.equal(mayPause(doc({ folderOff: true }), place()), false);
    assert.equal(mayPause(doc(), place({ state: { kind: "no-consent" } })), false);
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
