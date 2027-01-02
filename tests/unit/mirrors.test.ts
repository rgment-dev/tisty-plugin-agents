import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MirrorPaused } from "tisty-api";
import { type End, keptIn, NOT_KEPT, partsOf, pausedIn, type Told } from "../../src/core/mirrors.ts";
import { state } from "../samples.ts";

const card = (mirror: string, paused?: readonly MirrorPaused[]): Told => ({
  mirror,
  of: null,
  way: "both",
  state: "in-step",
  said: "",
  may: [],
  review: null,
  ends: [],
  ...(paused && { paused }),
});
const whole: MirrorPaused = { by: "person", of: null, place: null };
const at = (where: string): MirrorPaused => ({ ...whole, place: where });
const alone = (id: string, where: string | null = null): MirrorPaused => ({ ...whole, of: { doc: id }, place: where });
const AGENTS = ["claude", "codex", "dsh", "antigravity"].map((id) => ({ id, name: id, on: true }));

describe("what the mirrors keep", () => {
  it("is nothing with no mirror, and untold while Tisty does not tell the pauses", () => {
    assert.deepEqual(keptIn([]), NOT_KEPT);
    assert.deepEqual(keptIn([card("a", []), card("b")]), { isKept: true, pauses: null, unplaced: [], files: [], own: new Map(), mirrors: ["a", "b"] });
  });

  it("tells each pause once, however many cards repeat it", () => {
    const all = keptIn([card("a", [whole]), card("a", [whole, alone("x")]), card("b", [whole])]);
    assert.deepEqual(all.pauses, [
      { mirror: "a", doc: null, place: null },
      { mirror: "a", doc: "x", place: null },
      { mirror: "b", doc: null, place: null },
    ]);
  });
});

describe("the assistants that are paused", () => {
  const off = (...cards: Told[]) => {
    const { allOn, agents } = pausedIn(state({ agents: AGENTS }), keptIn(cards));
    return { allOn, off: agents.filter((one) => !one.on).map(({ id }) => id) };
  };

  for (const [what, cards, told] of [
    ["one of its places", [card("claude-main", [at("claude")])], { allOn: true, off: ["claude"] }],
    ["a place of all", [card("all-rules", [at("antigravity")])], { allOn: true, off: ["antigravity"] }],
    ["its skills in the folder several read", [card("dsh-skills", [at("agents")])], { allOn: true, off: ["dsh"] }],
    ["those of all in that folder", [card("all-skills", [at("agents")])], { allOn: true, off: ["codex"] }],
    ["everything", [card("claude-main", [whole])], { allOn: false, off: [] }],
    ["one document", [card("claude-main", [alone("x"), alone("x", "claude")])], { allOn: true, off: [] }],
  ] as const)
    it(`are told by ${what}`, () => assert.deepEqual(off(...cards), told));

  it("stay off while Tisty says so and the person has yet to say where they go", () => {
    const agents = [{ id: "claude", name: "Claude", on: false }];
    const end = { state: "unplaced", to: { place: "claude" } } as unknown as Told["ends"][number];
    const away = keptIn([{ ...card("claude-main", []), ends: [end] }]);
    const isOn = (kept: typeof away) => pausedIn(state({ agents }), kept).agents[0].on;
    assert.equal(isOn(away), false);
    assert.equal(isOn(keptIn([card("claude-main", [])])), true);
  });

  it("are left as Tisty says where it does not tell the pauses", () => {
    const told = state({ allOn: false, agents: AGENTS });
    assert.equal(pausedIn(told, NOT_KEPT), told);
  });

  it("are asked for by all their places, and only theirs in the folder several read", () => {
    assert.deepEqual(partsOf("claude"), [{ place: "claude" }]);
    assert.deepEqual(partsOf("dsh"), [{ place: "dsh" }, { mirror: "dsh-skills", place: "agents" }]);
    assert.deepEqual(partsOf("codex"), [
      { place: "codex" },
      { mirror: "codex-skills", place: "agents" },
      { mirror: "all-skills", place: "agents" },
    ]);
    assert.equal(partsOf("antigravity").length, 3);
    assert.deepEqual(partsOf("nobody"), []);
  });
});

describe("a file of a mirror", () => {
  const end = (over: Partial<End>): End => ({
    to: { place: "claude", file: "CLAUDE.md" },
    part: null,
    state: "waiting",
    against: null,
    rivals: [],
    changedAt: null,
    said: "",
    stopped: null,
    ...over,
  });
  const only = (over: Partial<End>) => keptIn([{ ...card("claude-main", []), of: { doc: "x" }, ends: [end(over)] }]).files[0];

  it("tells which way it goes, whose it is and who else goes to it", () => {
    const plain = { mirror: "claude-main", doc: "x", place: "claude", file: "CLAUDE.md", said: "", changedAt: null };
    assert.deepEqual(only({}), { ...plain, state: "waiting", isComing: false, isTheirs: false });
    assert.equal(only({ asks: "in" }).isComing, true);
    assert.equal(only({ why: "stranger" }).isTheirs, true);
    assert.deepEqual(only({ rivals: [{ doc: "y" }] as End["rivals"] }).rivals, ["y"]);
  });

  it("is none where the place has yet to be chosen", () => {
    const told = keptIn([{ ...card("claude-main", []), of: { doc: "x" }, ends: [end({ state: "unplaced", to: { place: "claude" } as End["to"] })] }]);
    assert.deepEqual([told.files, told.unplaced], [[], [{ mirror: "claude-main", place: "claude" }]]);
  });
});
