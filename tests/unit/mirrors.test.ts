import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AgentDoc, AgentPlaceState, MirrorPaused } from "tisty-api";
import { docPausedIn, keptIn, NOT_KEPT, partsOf, pausedIn, type Told } from "../../src/core/mirrors.ts";
import { doc, place, state } from "../samples.ts";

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
    assert.deepEqual(keptIn([card("a", []), card("b")]), { isKept: true, pauses: null, unplaced: [], files: [] });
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
    const file = doc({ places: [place({ state: { kind: "off" } })] });
    assert.equal(docPausedIn("x", file, away).places[0].state.kind, "off");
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

describe("a document some pause holds", () => {
  const told = (over: Partial<AgentDoc>, ...paused: MirrorPaused[]) =>
    docPausedIn("x", doc(over), keptIn([card("claude-main", paused)]));
  const stands = (kind: "synced" | "off" | "no-consent", ...paused: MirrorPaused[]) =>
    told({ places: [place({ state: { kind } as AgentPlaceState })] }, ...paused).places[0].state.kind;

  it("says it is not applied here, and that it is once it goes on", () => {
    assert.equal(told({ here: "applied" }, alone("x")).here, "declined");
    assert.equal(told({ here: "declined" }).here, "applied");
    assert.equal(told({ here: "declined" }, alone("x")).here, "declined");
    assert.equal(told({ here: "applied" }, alone("other")).here, "applied");
    assert.equal(told({ here: "declined" }, alone("x", "claude")).here, "declined");
    assert.equal(told({ here: "applied" }, alone("x", "claude")).here, "applied");
  });

  it("is told as Tisty has it when it is a skill, taken out by no pause", () => {
    for (const here of ["applied", "declined"] as const) assert.equal(told({ kind: "skill", here }).here, here);
  });

  it("goes on waiting for its first yes, paused or not", () => {
    for (const here of ["waiting", "contested", "not-agreed"] as const) {
      assert.equal(told({ here }, alone("x")).here, here);
      assert.equal(told({ here }).here, here);
    }
  });

  it("has its files off with their assistant or with all of them", () => {
    assert.equal(stands("synced", at("claude")), "off");
    assert.equal(stands("synced", whole), "off");
    assert.equal(stands("synced", at("copilot")), "synced");
    assert.equal(stands("off"), "pending");
    assert.equal(stands("no-consent", whole), "no-consent");
    assert.equal(told({}, whole).folderOff, true);
  });

  it("is left as it is when it is a hook, which no mirror keeps yet", () => {
    const hook = doc({ kind: "hook", here: "declined" });
    assert.equal(docPausedIn("x", hook, keptIn([card("a", [whole])])), hook);
  });
});
