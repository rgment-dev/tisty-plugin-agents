import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Carried } from "../../src/core/carried.ts";
import type { CardFile } from "../../src/core/card-files.ts";
import { hereOf, isAllOff, whoseOf } from "../../src/core/here.ts";
import { type Mirrored, NOT_KEPT } from "../../src/core/mirrors.ts";
import { cardFile, DOC, folder } from "../samples.ts";

const KEPT: Mirrored = { ...NOT_KEPT, isKept: true, pauses: [] };
const RULE = { kind: "rule", level: "global", address: "global/rule/style.md", isMarked: false } as const;
const ALL = { of: "everyone", name: "" } as const;
const THIS = { of: "this", name: "Here" } as const;
const OTHER = { of: "other", name: "Pear" } as const;
const still = (place: string | null) => ({ mirror: "all-rules", doc: DOC, place, by: "plugin" }) as const;

const here = (
  files: readonly CardFile[] = [cardFile()],
  { carried = RULE, whose = ALL, kept = KEPT }: {
    carried?: Pick<Carried, "kind" | "level" | "address" | "isMarked">;
    whose?: Parameters<typeof hereOf>[3];
    kept?: Mirrored;
  } = {},
) => hereOf(DOC, carried, files, whose, kept);

describe("how a document stands here", () => {
  it("applies when its files are kept, or when it has none yet", () => {
    assert.deepEqual([here(), here([])], ["applied", "applied"]);
  });

  it("is newer when it is for someone this version does not know", () => {
    assert.equal(here([], { carried: { ...RULE, level: "later" } }), "newer");
  });

  it("is of another computer by its folder, whatever its files say", () => {
    assert.equal(here([cardFile({ state: "shared" })], { whose: OTHER }), "other-computer");
    assert.equal(here([], { carried: { ...RULE, kind: "memory" }, whose: OTHER }), "other-memory");
  });

  it("waits for the yes to send it, and to what it says once its file is there", () => {
    const asking = cardFile({ state: "waiting" });
    assert.equal(here([asking]), "waiting");
    assert.equal(here([asking, cardFile({ state: "waiting", changedAt: "2026-01-01T00:00:00Z" })]), "not-agreed");
    assert.equal(here([cardFile({ state: "waiting", isComing: true })]), "applied");
    assert.equal(here([cardFile({ state: "waiting", isTheirs: true })]), "applied");
  });

  it("is to be decided when another goes to its file, and aside once it was left out for it", () => {
    const contested = cardFile({ state: "shared", rivals: ["other"] });
    assert.equal(here([contested]), "contested");
    assert.equal(here([contested], { kept: { ...KEPT, pauses: [still(null)] } }), "aside");
  });

  it("is declined when the person left it out, and not by a part of it", () => {
    assert.equal(here([cardFile()], { kept: { ...KEPT, pauses: [still(null)] } }), "declined");
    assert.equal(here([cardFile({ isLeft: true })], { kept: { ...KEPT, pauses: [still("claude")] } }), "applied");
  });

  it("is declined as a skill only when it is out of each folder", () => {
    const skill = { ...RULE, kind: "skill", address: "global/skill/tidy/SKILL.md" } as const;
    const [out, kept] = [cardFile({ isLeft: true }), cardFile()];
    assert.equal(here([out, out], { carried: skill }), "declined");
    assert.equal(here([out, kept], { carried: skill }), "applied");
  });

  it("is apart when its header and its folder say two computers", () => {
    const marked = { ...RULE, isMarked: true };
    assert.equal(here([], { carried: marked }), "apart");
    assert.equal(here([], { whose: THIS }), "apart");
    assert.equal(here([cardFile()], { carried: marked, whose: THIS }), "applied");
  });

  it("is apart when its mark is of another computer, so that its mirror does not take it", () => {
    const marked = { ...RULE, isMarked: true };
    const kept = { ...KEPT, mirrors: ["all-rules"] };
    assert.equal(here([], { carried: marked, whose: THIS, kept }), "apart");
    const unplaced = ["claude", "copilot", "gemini", "antigravity"].map((place) => ({ mirror: "all-rules", place }));
    assert.equal(here([], { carried: marked, whose: THIS, kept: { ...kept, unplaced } }), "applied");
  });
});

describe("whose a document is", () => {
  it("is told by its folder, and by its mark where that says nothing", () => {
    assert.deepEqual(whoseOf({ ...folder("pear", null, "Pear"), computer: "other" }, { isMarked: false }), OTHER);
    assert.deepEqual([true, false].map((isMarked) => whoseOf(null, { isMarked }).of), ["this", "everyone"]);
  });
});

describe("whether all is off", () => {
  it("is when it never started or the person stopped it whole", () => {
    assert.equal(isAllOff(NOT_KEPT), true);
    assert.equal(isAllOff(KEPT), false);
    assert.equal(isAllOff({ ...KEPT, pauses: [{ ...still("claude"), doc: null }] }), false);
    assert.equal(isAllOff({ ...KEPT, pauses: [{ ...still(null), doc: null }] }), true);
  });
});
