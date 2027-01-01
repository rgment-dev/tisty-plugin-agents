import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { copiesOfSkill, shortOfClaude } from "../../src/core/skill-copies.ts";
import { given, places, row } from "../agents.ts";

const here = (...names: readonly string[]) => places(...names).items;
const told = (...args: Parameters<typeof copiesOfSkill>) =>
  copiesOfSkill(...args).map(({ folder, readers, change }) => [change, folder, readers.join(", ")]);

describe("the folders a skill would be in", () => {
  it("are the ones the person gave, each with who reads it", () => {
    assert.deepEqual(told(here("agents", "claude", "codex", "cursor", "kiro"), "tidy", "global"), [
      ["add", "{home}/.agents/skills/tidy", "Codex, Cursor"],
      ["add", "{home}/.claude/skills/tidy", "Claude"],
      ["add", "{home}/.kiro/skills/tidy", "Kiro"],
    ]);
  });

  it("stay, or are left, when it was for someone else", () => {
    const all = here("agents", "claude", "codex");
    assert.deepEqual(told(all, "tidy", "global", "shared"), [
      ["keep", "{home}/.agents/skills/tidy", "Codex"],
      ["add", "{home}/.claude/skills/tidy", "Claude"],
    ]);
    assert.deepEqual(told(all, "tidy", "claude", "global"), [
      ["keep", "{home}/.claude/skills/tidy", "Claude"],
      ["leave", "{home}/.agents/skills/tidy", "Codex"],
    ]);
  });

  it("leave out one that is gone or is only read", () => {
    const gone = { ...given("claude"), state: "missing" as const };
    const read = { ...given("agents"), uses: ["in" as const] };
    assert.deepEqual(told([gone, read], "tidy", "global"), []);
  });

  it("are named as the person keeps them when that is elsewhere", () => {
    assert.deepEqual(told([{ ...given("claude"), title: "work" }], "tidy", "claude"), [
      ["add", "work/skills/tidy", "Claude"],
    ]);
  });
});

describe("the skills Claude does not get", () => {
  const skill = (id: string, over = {}) =>
    row(id, { kind: "skill", level: "shared", name: `${id}/SKILL.md`, skill: id, ...over });
  const named = (...args: Parameters<typeof shortOfClaude>) => shortOfClaude(...args).map(({ id }) => id);
  const all = here("claude", "agents", "codex");

  it("are the ones of the shared folder for every computer, once each", () => {
    const rows = [
      skill("tidy"),
      skill("notes", { name: "tidy/notes.md", skill: "tidy" }),
      skill("again", { name: "Tidy/SKILL.md", skill: "Tidy" }),
      skill("mine", { everyone: false }),
      skill("all", { level: "global" }),
    ];
    assert.deepEqual(shortOfClaude(rows, all), [{ id: "tidy", name: "tidy", readers: ["Codex"] }]);
  });

  it("leave out one Claude has by another document", () => {
    assert.deepEqual(named([skill("tidy"), skill("own", { level: "claude", skill: "Tidy", everyone: false })], all), []);
  });

  it("are none while Claude is not used here", () => {
    assert.deepEqual(named([skill("tidy")], here("agents", "codex")), []);
  });
});
