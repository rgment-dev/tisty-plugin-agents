import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AgentDoc, AgentPlaceState, MirrorPaused } from "tisty-api";
import { docPausedIn, fileAt, keptIn, type MirroredFile, NOT_KEPT, partsOf, pausedIn, type Told } from "../../src/core/mirrors.ts";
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

  it("is out of here when it is a skill paused in each of its places, as taking it out leaves it", () => {
    const goes = ["claude", "agents"].map((one) => ({ state: "paused", rivals: [], to: { place: one, file: SKILL } }));
    const skill = (...paused: MirrorPaused[]) => {
      const kept = { ...card("all-skills", paused), of: { doc: "x" }, ends: goes as unknown as Told["ends"] };
      return docPausedIn("x", doc({ kind: "skill", here: "applied" }), keptIn([kept])).here;
    };
    assert.equal(skill(alone("x", "claude"), alone("x", "agents")), "declined");
    assert.equal(skill(alone("x", "claude")), "applied");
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

const file = (mirror: string, at: string, name: string, doc = "x"): MirroredFile => ({
  mirror,
  doc,
  place: at,
  file: name,
  state: "in-step",
});
const SKILL = "skills/review/SKILL.md";
const skillIn = (agent: string, folder: string) => place({ agent, path: `{home}/${folder}/${SKILL}` });

describe("a file the assistant already had", () => {
  const theirs = { kept: false, unit: "{home}/.claude/CLAUDE.md" };
  const isLeft = (...paused: MirrorPaused[]) => {
    const end = { state: "waiting", rivals: [], to: { place: "claude", file: "CLAUDE.md" } } as unknown as Told["ends"][number];
    const kept = keptIn([{ ...card("claude-main", paused), of: { doc: "x" }, ends: [end] }]);
    return docPausedIn("x", doc({ places: [place({ theirs })] }), kept).places[0].theirs?.kept;
  };

  it("is left to it while the document is paused in that place, and nowhere else", () => {
    assert.equal(isLeft(alone("x", "claude")), true);
    assert.equal(isLeft(), false);
    assert.equal(isLeft(alone("x", "codex")), false);
    assert.equal(isLeft(alone("other", "claude")), false);
  });
});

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
