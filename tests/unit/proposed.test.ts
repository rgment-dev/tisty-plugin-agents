import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FieldsRead, FolderCard } from "tisty-api";
import { byFolder, isOfAssistants, isRetargeted, madeBy, retimedBy } from "../../src/core/proposed.ts";
import { review } from "../answered.ts";
import { folder } from "../samples.ts";

const says = (fields: FieldsRead | null) => review({ fields });
const agent = (...all: string[]): FieldsRead => ({ agent: all });

describe("what an assistant proposes, by its header", () => {
  it("goes to another file when its address or its computer is another", () => {
    const now = agent("claude/rule/a.md", "on-b2");
    assert.equal(isRetargeted(says(agent("on-b2", "claude/rule/a.md")), now), false);
    assert.equal(isRetargeted(says({ agent: "claude/rule/a.md" }), { agent: "claude/rule/a.md" }), false);
    for (const other of [agent("claude/rule/a.md"), agent("codex/rule/a.md", "on-b2"), {}])
      assert.equal(isRetargeted(says(other), now), true);
  });

  it("goes nowhere else while either header is not known", () => {
    assert.equal(isRetargeted(says(null), agent("claude/rule/a.md")), false);
    for (const unknown of [null, undefined, {}]) assert.equal(isRetargeted(says(agent("x")), unknown), false);
  });

  it("changes when a hook runs only if one of those lines does", () => {
    const now = { "hook-event": "stop", "hook-agents": ["claude-code", "codex"], "hook-timeout": 5 };
    assert.equal(retimedBy(says({ ...now, tags: "x" }), now), null);
    assert.equal(retimedBy(says(null), now), null);
    assert.deepEqual(retimedBy(says({ ...now, "hook-timeout": 9 }), now), {
      was: "hook-event: stop\nhook-timeout: 5\nhook-agents: claude-code, codex",
      now: "hook-event: stop\nhook-timeout: 9\nhook-agents: claude-code, codex",
    });
  });

  it("names what it asks to make", () => {
    const named = (title: string | null, fields: FieldsRead | null) => madeBy(review({ title, fields }));
    assert.deepEqual(named(null, agent("global/skill/tidy/SKILL.md")), { kind: "skill", name: "tidy" });
    assert.deepEqual(named("Commits", { agent: "claude/rule/commits.md" }), { kind: "rule", name: "Commits" });
    assert.deepEqual(named("Something", null), { kind: null, name: "Something" });
  });

  it("is of the assistants unless its header says nothing of them", () => {
    assert.equal(isOfAssistants(says(null)), true);
    assert.equal(isOfAssistants(says(agent("claude/rule/a.md"))), true);
    assert.equal(isOfAssistants(says({ tags: "x" })), false);
  });
});

describe("what a document says by the folder it is in", () => {
  const of = (id: string, parent: string | null, computer: FolderCard["computer"] = null): FolderCard => ({
    ...folder(id, parent, id),
    computer,
  });
  const folders = [of("root", null), of("all", "root", "everyone"), of("home", "root", "this"), of("in", "home"), of("far", "root", "other")];
  const now = agent("claude/rule/a.md", "on-b2", "paused");

  for (const [where, said] of [
    ["in", ["claude/rule/a.md", "paused", "on-{computer}"]],
    ["all", ["claude/rule/a.md", "paused"]],
    ["far", null],
    ["root", null],
    ["gone", null],
    [null, null],
  ] as const)
    it(`is ${said?.join(", ") ?? "left as it is"} in ${where}`, () => {
      assert.deepEqual(byFolder(now, where, folders), said);
    });

  it("is left as it is when it could not be read", () => {
    assert.equal(byFolder(null, "in", folders), null);
  });
});
