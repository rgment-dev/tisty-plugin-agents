import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MirrorState } from "tisty-api";
import { toneOf } from "../../src/ui/pill.ts";
import {
  isFronted,
  isUnfitForAll,
  pausable,
  readsAsMemory,
  standOf,
  standsStill,
  theirsOf,
  worstOf,
} from "../../src/core/standing.ts";
import { carriedOf } from "../mirrored.ts";
import { cardFile } from "../samples.ts";
import { doc, skillDoc } from "../shown.ts";

const standing = (...states: readonly MirrorState[]) => worstOf(states.map((state) => cardFile({ state })));

describe("how the file that stands worst stands", () => {
  it("is nothing where no file is", () => {
    assert.equal(worstOf([]), null);
  });

  for (const [states, worst] of [
    [["in-step", "changed-both", "changed-outside"], "changed-both"],
    [["to-write", "changed-outside", "missing"], "changed-outside"],
    [["paused", "missing", "waiting"], "missing"],
    [["shared", "waiting"], "waiting"],
    [["cannot", "paused", "behind"], "behind"],
    [["unplaced", "paused"], "unplaced"],
    [["in-step", "to-write", "blank"], "blank"],
    [["in-step", "to-write"], "to-write"],
  ] as const)
    it(`is ${worst} among ${states.join(", ")}`, () => {
      assert.equal(standing(...states), worst);
      assert.equal(standing(...[...states].reverse()), worst);
    });

  it("waits where its assistant had one, and changed there when what it says is to come in", () => {
    assert.equal(standOf(cardFile({ state: "changed-outside", isTheirs: true })), "waiting");
    assert.equal(standOf(cardFile({ state: "waiting", isComing: true })), "changed-outside");
    assert.equal(standOf(cardFile({ state: "waiting" })), "waiting");
  });
});

describe("a file Tisty does not write", () => {
  const rule = carriedOf(doc());
  const headed = carriedOf(doc(), "---\npaths: src\n---\nUse tabs\n");
  const cannot = cardFile({ state: "cannot" });

  it("goes only as text when the rule for all has a header of its own", () => {
    assert.deepEqual([isFronted(cannot, headed), isFronted(cannot, rule)], [true, false]);
    assert.equal(isFronted(cannot, carriedOf(doc({ level: "claude" }), "---\npaths: src\n---\nUse tabs\n")), false);
  });

  it("is told in the words of Tisty only where nothing else tells why", () => {
    assert.deepEqual([standsStill(cannot, headed), standsStill(cannot, rule)], [false, true]);
    assert.equal(standsStill(cardFile({ state: "behind" }), rule), true);
    assert.equal(standsStill(cardFile({ state: "behind", isLeft: true }), rule), false);
    assert.equal(standsStill(cardFile({ state: "paused" }), rule), false);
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
      assert.equal(isUnfitForAll({ ...carriedOf(doc()), ...over }), isUnfit);
    });
});

describe("the assistants that can be paused from a document", () => {
  const rule = carriedOf(doc());
  const codex = { agent: "codex", name: "Codex" };

  it("are the ones with a file, unless it is a skill or the file is not allowed", () => {
    const claude = { agent: "claude", name: "Claude", isOff: false };
    assert.deepEqual(pausable(rule, [cardFile()]), [claude]);
    assert.deepEqual(pausable(carriedOf(skillDoc()), [cardFile()]), []);
    assert.deepEqual(pausable(rule, [cardFile({ state: "unplaced" })]), []);
  });

  it("are told once each, however many of its files it writes", () => {
    const [one, two] = [cardFile(codex), cardFile({ ...codex, isStopped: true })];
    assert.deepEqual(pausable(rule, [one, one]), [{ ...codex, isOff: false }]);
    assert.deepEqual(pausable(rule, [one, two]), [{ ...codex, isOff: true }]);
    assert.deepEqual(pausable(rule, [two, one]), [{ ...codex, isOff: true }]);
  });
});

describe("what an assistant already had where a skill would go", () => {
  const held = (path: string, unit: string) => cardFile({ path, unit, state: "waiting", isTheirs: true });

  it("is nothing where nothing was there", () => {
    assert.deepEqual(theirsOf([]), []);
    assert.deepEqual(theirsOf([cardFile()]), []);
  });

  it("is each one once, by the first file that stands there", () => {
    const files = [held("a/1", "a"), cardFile(), held("a/2", "a"), held("b/1", "b")];
    assert.deepEqual(
      theirsOf(files).map(({ path }) => path),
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
