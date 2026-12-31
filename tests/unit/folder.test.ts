import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AgentRow, AgentsState, DocCard } from "tisty-api";
import {
  awaitingIn,
  filesChanged,
  type FolderRead,
  idleSkills,
  keptOf,
  shelvesOf,
  stageOf,
} from "../../src/core/folder.ts";
import { proposed } from "../answered.ts";
import { doc, docCard, folder, place, row, skillMeter, state } from "../samples.ts";

const read = (over: Partial<FolderRead> = {}): FolderRead => ({
  state: state({ folder: "root", home: "home" }),
  rows: [],
  folders: [folder("root", null, "AGENTS"), folder("all", "root", "Global")],
  docs: [],
  drafts: [],
  reviews: [],
  filesWaiting: 0,
  memoriesWaiting: [],
  filesNew: 0,
  short: [],
  unasked: [],
  meters: null,
  hookAgents: [],
  kept: null,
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

describe("what waits for the person in a document", () => {
  const claude = { id: "claude", name: "Claude", on: true };
  const gemini = { id: "gemini", name: "Gemini", on: true };

  for (const [kind, waits] of [
    ["outside", true],
    ["both", true],
    ["unproven", true],
    ["synced", false],
    ["pending", false],
  ] as const)
    it(`${waits ? "are" : "are not"} among the ones that wait when they stand as ${kind}`, () => {
      const state = kind === "outside" ? { kind, gone: false, mine: true } : { kind };
      assert.equal(awaitingIn("a", doc({ places: [place({ state })] })) !== null, waits);
    });

  for (const [here, whys] of [
    ["not-agreed", ["approve"]],
    ["waiting", ["apply"]],
    ["approved-waiting", ["apply"]],
    ["contested", ["settle"]],
    ["apart", ["settle"]],
    ["placed-by-agent", ["settle"]],
    ["applied", undefined],
    ["declined", undefined],
    ["hook-waiting", undefined],
    ["other-computer", undefined],
  ] as const)
    it(`is ${whys ?? "nothing"} when it is ${here} here`, () => {
      assert.deepEqual(awaitingIn("a", doc({ here }))?.whys, whys);
    });

  it("is told by every reason it has", () => {
    const places = [place({ state: { kind: "both" } })];
    const found = awaitingIn("a", doc({ places, here: "approved-waiting", proposal: proposed() }));
    assert.deepEqual(found?.whys, ["outside", "approve", "apply"]);
  });

  it("keeps from being kept up only whom it is for, when it has no file yet", () => {
    const held = (level: string) => {
      const one = awaitingIn("a", doc({ level, places: [], here: "waiting" }));
      assert.ok(one);
      const all = { docs: [one], isWhole: true };
      return [keptOf(claude, all), keptOf(gemini, all)];
    };
    assert.deepEqual(held("global"), ["waits", "waits"]);
    assert.deepEqual(held("claude"), ["waits", "kept"]);
    assert.deepEqual(held("shared"), ["kept", "waits"]);
  });

  it("reach each assistant that reads the file", () => {
    const state = { kind: "both" } as const;
    const changed = awaitingIn("a", doc({ places: [place({ agent: "codex", readers: ["Codex", "Gemini"], state })] }));
    assert.ok(changed);
    const outside = { docs: [changed], isWhole: true };
    assert.equal(keptOf(gemini, outside), "outside");
    assert.equal(keptOf(claude, outside), "kept");
    assert.equal(keptOf({ ...gemini, on: false }, outside), "paused");
  });

  it("count a file made of several documents once", () => {
    const state = { kind: "both" } as const;
    const held = (id: string, path: string) => {
      const one = awaitingIn(id, doc({ places: [place({ state, path })] }));
      assert.ok(one);
      return one;
    };
    assert.equal(filesChanged([held("a", "one"), held("b", "one"), held("c", "two")]), 2);
  });

  it("are not known to be none until all are read", () => {
    assert.equal(keptOf(claude, null), "unknown");
    assert.equal(keptOf(claude, { docs: [], isWhole: false }), "unknown");
    assert.equal(keptOf(claude, { docs: [], isWhole: true }), "kept");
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
  ].map((one) => ({ ...one, everyone: false }));
  const docs = rows.map(({ id }) => paper(id, "claude"));
  const folders = [
    folder("root", null, "AGENTS"),
    folder("all", "root", "Global"),
    folder("home", "root", "This computer"),
    folder("claude", "home", "Claude"),
    folder("other", "root", "Another computer"),
  ];
  const skills = [
    skillMeter({ name: "idle", uses: 0 }),
    skillMeter({ name: "used", uses: 1 }),
    skillMeter({ name: "unseen", uses: 0, unseenIn: ["Codex"] }),
    skillMeter({ name: "rule", uses: 0 }),
  ];
  const idle = (meters: FolderRead["meters"]) =>
    idleSkills(read({ rows, docs, folders, meters })).map(({ id }) => id);

  it("are those whose use can be seen and is none, each once", () => {
    assert.deepEqual(idle({ hooks: [], skills, countsSkills: true }), ["idle"]);
  });

  it("are only the ones of this computer, as the sidebar counts them", () => {
    const meters = { hooks: [], skills, countsSkills: true };
    const ids = (over: Partial<FolderRead>) =>
      idleSkills(read({ rows, docs, folders, meters, ...over })).map(({ id }) => id);
    assert.deepEqual(ids({ rows: rows.map((one) => ({ ...one, everyone: true })) }), []);
    assert.deepEqual(ids({ docs: rows.map(({ id }) => paper(id, "other")) }), []);
    assert.deepEqual(ids({ docs: rows.map(({ id }) => paper(id, "home")) }), ["idle"]);
    assert.deepEqual(ids({ state: state({ folder: "root", home: null }) }), []);
  });

  it("are none where use is not counted or not known", () => {
    assert.deepEqual(idle({ hooks: [], skills, countsSkills: false }), []);
    assert.deepEqual(idle(null), []);
    assert.deepEqual(idleSkills(read({ meters: { hooks: [], skills, countsSkills: true } })), []);
  });
});
