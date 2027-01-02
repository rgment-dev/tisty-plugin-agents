import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DocListed } from "tisty-api";
import { besideNew, heldIn, homesIn, reachingHere } from "../../src/core/held.ts";
import { keptIn, NOT_KEPT, type Told } from "../../src/core/mirrors.ts";
import { stanceOf } from "../../src/core/stance.ts";
import { given } from "../mirrored.ts";
import { docCard, folder } from "../samples.ts";

const FOLDERS = [
  { ...folder("notes", null), computer: null },
  folder("root", "notes", "AGENTS"),
  folder("all", "root", "Global"),
  folder("home", "root", "Here", "this"),
  folder("claude", "home", "Claude", "this"),
  folder("pear", "root", "Pear", "other"),
];
const paper = (id: string, inside: string | null, agent: string | string[], over: Partial<DocListed> = {}) =>
  docCard(id, inside ?? "", { folder: inside, title: id, fields: { agent }, wordsFields: null, ...over });
const held = (...docs: DocListed[]) => heldIn(FOLDERS, docs);

describe("the folders of AGENTS", () => {
  it("are found by what Tisty says of each, whatever they are called and wherever they are", () => {
    assert.deepEqual(homesIn(FOLDERS), { folder: "root", home: "home" });
    assert.deepEqual(homesIn(FOLDERS.slice(0, 3)), { folder: "root", home: null });
    assert.deepEqual(homesIn(FOLDERS.slice(0, 1)), { folder: null, home: null });
  });
});

describe("what AGENTS holds", () => {
  it("is each document by its header and its folder", () => {
    const { rows } = held(
      paper("style", "all", "global/rule/style.md"),
      paper("tidy", "claude", ["codex/skill/tidy/SKILL.md", "on-a1"], { wordsFields: { name: "Tidy up" } }),
      paper("guard", "pear", "global/hook/guard.ps1"),
      paper("none", "all", "nothing of an assistant"),
    );
    assert.deepEqual(rows, [
      { id: "style", kind: "rule", level: "global", name: "style.md", label: "style", everyone: true, skill: null },
      { id: "tidy", kind: "skill", level: "shared", name: "tidy/SKILL.md", label: "Tidy up", everyone: false, skill: "tidy" },
      { id: "guard", kind: "hook", level: "global", name: "guard.ps1", label: "guard.ps1", everyone: false, skill: null },
    ]);
  });

  it("leaves out what is archived and the pages of another", () => {
    const agent = "global/rule/a.md";
    const { docs, rows } = held(paper("old", "all", agent, { archived: true }), paper("page", "all", agent, { pageOf: "x" }));
    assert.deepEqual([docs, rows], [[], []]);
  });

  it("tells what is for all from what is of this computer, and neither is of another", () => {
    const all = held(
      paper("style", "all", "global/rule/style.md"),
      paper("mine", "claude", "claude/rule/CLAUDE.md"),
      paper("theirs", "pear", "claude/rule/CLAUDE.md"),
    );
    const ids = (rows: readonly { readonly id: string }[]) => rows.map(({ id }) => id);
    assert.deepEqual(ids(besideNew(all, true)), ["style"]);
    assert.deepEqual(ids(besideNew(all, false)), ["mine"]);
    assert.deepEqual(ids(reachingHere(all)), ["style", "mine"]);
  });
});

describe("how the sync stands", () => {
  const card = (paused: Told["paused"] = []): Told => ({
    mirror: "claude-main", of: null, way: "both", state: "in-step", said: "", may: [], review: null, ends: [], paused,
  });
  const places = ["codex", "claude", "agents"].map(given);
  const stands = (kept: Parameters<typeof stanceOf>[1]) => {
    const { consented, allOn, agents } = stanceOf(held(), kept, places);
    return { consented, allOn, on: agents.filter((one) => one.on).map(({ name }) => name) };
  };

  it("is told by the mirrors and the folders that were given", () => {
    assert.deepEqual(stands(keptIn([card()])), { consented: true, allOn: true, on: ["Claude", "Codex"] });
    assert.deepEqual(stands(keptIn([card([{ by: "person", of: null, place: "codex" }])])), { consented: true, allOn: true, on: ["Claude"] });
    assert.equal(stands(keptIn([card([{ by: "plugin", of: null, place: null }])])).allOn, false);
    assert.equal(stands(NOT_KEPT).consented, false);
  });

  it("is never told as off when Tisty could not tell", () => {
    assert.deepEqual(stands(null), { consented: true, allOn: true, on: ["Claude", "Codex"] });
  });
});
