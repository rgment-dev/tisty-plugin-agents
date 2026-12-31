import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { VersionCard } from "tisty-api";
import { fileAt, withCopies } from "../../src/core/copies.ts";
import type { MirroredFile } from "../../src/core/mirrors.ts";
import { place } from "../samples.ts";

const file = (mirror: string, at: string, name: string, doc = "x"): MirroredFile => ({
  mirror,
  doc,
  place: at,
  file: name,
});
const SKILL = "skills/review/SKILL.md";
const skillIn = (agent: string, folder: string) => place({ agent, path: `{home}/${folder}/${SKILL}` });

describe("the file a place of a document is", () => {
  it("is told by its assistant and the whole of its name", () => {
    const main = file("claude-main", "claude", "CLAUDE.md");
    assert.deepEqual(fileAt(place(), "x", [main]), { place: "claude", file: "CLAUDE.md" });
    assert.equal(fileAt(place(), "other", [main]), null);
    assert.equal(fileAt(place({ agent: "codex" }), "x", [main]), null);
    assert.equal(fileAt(place({ path: "{home}/.claude/MY-CLAUDE.md" }), "x", [main]), null);
  });

  it("is one in the folder several read, however many mirrors write it", () => {
    const shared = [file("codex-skills", "agents", SKILL), file("all-skills", "agents", SKILL)];
    const all = [...shared, file("all-skills", "claude", SKILL)];
    const there = { place: "agents", file: SKILL };
    assert.deepEqual(fileAt(skillIn("codex", ".agents"), "x", all), there);
    assert.deepEqual(fileAt(skillIn("claude", ".claude"), "x", all), { place: "claude", file: SKILL });
    assert.equal(fileAt(skillIn("dsh", ".agents"), "x", all), null);
    const own = file("dsh-skills", "agents", SKILL);
    assert.deepEqual(fileAt(skillIn("dsh", ".agents"), "x", [own]), there);
  });

  it("is told by its folder where an assistant has two with the same skills", () => {
    const both = [file("all-skills", "antigravity-skills", SKILL), file("all-skills", "antigravity-own", SKILL)];
    const at = (folder: string) => fileAt(skillIn("antigravity", folder), "x", both)?.place;
    assert.equal(at(".gemini/config"), "antigravity-skills");
    assert.equal(at(".gemini/antigravity"), "antigravity-own");
    assert.equal(at("elsewhere"), undefined);
  });

  it("is none when it could be two", () => {
    const two = [file("claude-main", "claude", "CLAUDE.md"), file("claude-main", "claude", ".claude/CLAUDE.md")];
    assert.equal(fileAt(place(), "x", two), null);
  });
});

describe("the copies told of a file", () => {
  const version = (n: string, at: string, first = false): VersionCard => ({
    of: { place: "claude", file: "CLAUDE.md", version: n },
    at,
    bytes: 10,
    by: null,
    name: null,
    first,
  });
  const FIRST = "2026-06-01T09:05:00Z";

  it("leave those of the assistants where none is told", () => {
    const at = place({ copies: [{ copy: 4, bytes: 10, pinned: false, savedAt: FIRST }] });
    assert.deepEqual(withCopies(at, []), { at, copies: new Map() });
  });

  it("take their place, the latest with the highest number, and keep which one stays for good", () => {
    const at = place({ copies: [{ copy: 1, bytes: 10, pinned: true, savedAt: FIRST }] });
    const told = [version("9", ""), version("1", "2026-06-01T09:05:00.000Z", true)];
    const { at: now, copies } = withCopies(at, told);
    assert.deepEqual(now.copies, [
      { copy: 2, bytes: 10, pinned: false, savedAt: null },
      { copy: 1, bytes: 10, pinned: true, savedAt: "2026-06-01T09:05:00.000Z" },
    ]);
    assert.deepEqual([...copies], [
      [2, { of: told[0].of, was: null }],
      [1, { of: told[1].of, was: 1 }],
    ]);
  });

  it("are none of the old ones when two of those could be it", () => {
    const twin = { bytes: 10, pinned: false, savedAt: FIRST };
    const at = place({ copies: [{ copy: 1, ...twin }, { copy: 2, ...twin }] });
    assert.equal(withCopies(at, [version("1", FIRST)]).copies.get(1)?.was, null);
  });
});
