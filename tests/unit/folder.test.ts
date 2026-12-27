import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AgentRow, AgentsState, DocCard } from "tisty-api";
import {
  type FolderRead,
  idleSkills,
  shelvesOf,
  stageOf,
} from "../../src/core/folder.ts";
import { docCard, folder, row, skillMeter, state } from "../samples.ts";

const read = (over: Partial<FolderRead> = {}): FolderRead => ({
  state: state({ folder: "root", home: "home" }),
  rows: [],
  folders: [folder("root", null, "AGENTS"), folder("all", "root", "Global")],
  docs: [],
  drafts: [],
  filesWaiting: 0,
  memoriesWaiting: [],
  short: [],
  unasked: [],
  meters: null,
  hookAgents: [],
  ...over,
});

const paper = (id: string, inside: string, over: Partial<DocCard> = {}) =>
  docCard(id, inside, { title: id, changedAt: null, ...over });

const skill = (id: string, name: string, over: Partial<AgentRow> = {}) =>
  row(id, { kind: "skill", name, skill: name.split("/")[0], ...over });

const held = (all: FolderRead): (readonly [string, string[]])[] =>
  shelvesOf(all).map(({ name, papers }) => [name, papers.map(({ id }) => id)]);

describe("how far the folder has come", () => {
  const stands = (over: Partial<AgentsState>) => stageOf(state(over));

  for (const [over, stage] of [
    [{ folder: null, held: 3, consented: true, allOn: true }, "unbrought"],
    [{ consented: true, allOn: true, held: 0 }, "syncs"],
    [{ consented: true, allOn: false, held: 0 }, "brought"],
    [{ consented: false, allOn: true, held: 2 }, "brought"],
    [{ consented: false, allOn: false, held: 0 }, "unbrought"],
  ] as const)
    it(`is ${stage} with ${JSON.stringify(over)}`, () => {
      assert.equal(stands(over), stage);
    });
});

describe("the shelves of the folder", () => {
  it("are none with no folder, and none with nothing", () => {
    const docs = [paper("a", "all")];
    assert.deepEqual(shelvesOf(read({ state: state({ folder: null }), docs })), []);
    assert.deepEqual(shelvesOf(read()), []);
  });

  it("go the folder itself, the one for all, this computer's and then by name", () => {
    const folders = [
      folder("root", null, "AGENTS"),
      folder("z", "root", "Zeta"),
      folder("home", "root", "This computer"),
      folder("b", "root", "Beta"),
      folder("all", "root", "Global"),
      folder("none", "root", "Empty"),
    ];
    const docs = ["z", "home", "b", "all", "root"].map((id) => paper(`in-${id}`, id));
    assert.deepEqual(
      shelvesOf(read({ folders, docs })).map(({ id }) => id),
      ["root", "all", "home", "b", "z"],
    );
  });

  it("hold all that lies deeper, saying in which folder, and leave a skill's unsaid", () => {
    const folders = [...read().folders, folder("claude", "all", "Claude"), folder("deep", "claude", "Deep")];
    const rows = [row("rule"), skill("tidy", "tidy/SKILL.md")];
    const docs = [paper("rule", "deep"), paper("tidy", "claude")];
    const [shelf] = shelvesOf(read({ folders, rows, docs }));
    assert.deepEqual(
      shelf?.papers.map(({ id, within }) => [id, within]),
      [
        ["rule", "Deep"],
        ["tidy", ""],
      ],
    );
  });

  it("orders rules, skills, hooks, memories and the rest, each by name", () => {
    const rows = [
      row("m", { kind: "memory" }),
      row("h", { kind: "hook" }),
      skill("s", "s/SKILL.md"),
      row("r2", { label: "b" }),
      row("r1", { label: "a" }),
    ];
    const docs = ["page", "m", "h", "s", "r2", "r1"].map((id) => paper(id, "all"));
    assert.deepEqual(held(read({ rows, docs })), [["Global", ["r1", "r2", "s", "h", "m", "page"]]]);
  });

  it("names a document by its row, else by its title, else by nothing", () => {
    const docs = [paper("a", "all", { title: "Titled" }), paper("b", "all", { title: undefined })];
    const [shelf] = shelvesOf(read({ rows: [], docs }));
    assert.deepEqual(shelf?.papers.map(({ label, kind }) => [label, kind]).sort(), [
      ["", null],
      ["Titled", null],
    ]);
  });

  it("leaves out what lies outside the folder, or in folders that go round", () => {
    const folders = [
      ...read().folders,
      folder("other", null, "Other"),
      folder("one", "two", "One"),
      folder("two", "one", "Two"),
      folder("self", "self", "Self"),
    ];
    const docs = [
      paper("away", "other"),
      paper("round", "one"),
      paper("alone", "self"),
      paper("unknown", "gone"),
      paper("kept", "all"),
    ];
    const memoriesWaiting = ["one", "other", "gone"];
    assert.deepEqual(held(read({ folders, docs, memoriesWaiting })), [["Global", ["kept"]]]);
  });

  it("folds the parts of a skill into it", () => {
    const rows = [
      skill("head", "tidy/SKILL.md"),
      skill("part", "tidy/list.md"),
      skill("deeper", "tidy/more/list.md"),
      skill("loose", "other/list.md"),
      skill("mine", "tidy/list.md", { level: "claude" }),
    ];
    const docs = rows.map((one) => paper(one.id, "all"));
    assert.deepEqual(held(read({ rows, docs }))[0]?.[1].toSorted(), ["head", "loose", "mine"]);
  });

  it("shows a folder whose memories wait though it holds nothing", () => {
    const folders = [...read().folders, folder("claude", "all", "Claude")];
    const [shelf, ...rest] = shelvesOf(read({ folders, memoriesWaiting: ["claude"] }));
    assert.deepEqual(rest, []);
    assert.deepEqual(shelf, { id: "all", name: "Global", papers: [], awaitsMemory: true });
  });
});

describe("the skills nobody used", () => {
  const rows = [
    skill("idle", "idle/SKILL.md"),
    skill("part", "idle/list.md"),
    skill("used", "used/SKILL.md"),
    skill("unseen", "unseen/SKILL.md"),
    skill("unmetered", "unmetered/SKILL.md"),
    row("rule"),
  ];
  const skills = [
    skillMeter({ name: "idle", uses: 0 }),
    skillMeter({ name: "used", uses: 1 }),
    skillMeter({ name: "unseen", uses: 0, unseenIn: ["Codex"] }),
    skillMeter({ name: "rule", uses: 0 }),
  ];
  const idle = (meters: FolderRead["meters"]) =>
    idleSkills(read({ rows, meters })).map(({ id }) => id);

  it("are those whose use can be seen and is none, each once", () => {
    assert.deepEqual(idle({ hooks: [], skills, countsSkills: true }), ["idle"]);
  });

  it("are none where use is not counted or not known", () => {
    assert.deepEqual(idle({ hooks: [], skills, countsSkills: false }), []);
    assert.deepEqual(idle(null), []);
    assert.deepEqual(idleSkills(read({ meters: { hooks: [], skills, countsSkills: true } })), []);
  });
});
