import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Activity, DocListed, HookState } from "tisty-api";
import {
  filesChanged,
  type FolderRead,
  keptOf,
  ownSkills,
  shelvesOf,
  stageOf,
  waitedIn,
} from "../../src/core/folder.ts";
import { keptIn, type Told } from "../../src/core/mirrors.ts";
import type { Row } from "../../src/core/held.ts";
import type { Stance } from "../../src/core/stance.ts";
import { isUnused } from "../../src/core/skill-use.ts";
import { docCard, folder, hook, row, quietActivity, skillActivity, state } from "../samples.ts";
import { review } from "../answered.ts";
import { given, mirroredOf } from "../mirrored.ts";
import { doc, place, SHARED_PATH, type Shown } from "../shown.ts";

const FOLDERS = [
  folder("root", null, "AGENTS"),
  folder("all", "root", "Global"),
  folder("home", "root", "This computer", "this"),
];
const read = (over: Partial<FolderRead> = {}): FolderRead => ({
  state: state({ folder: "root", home: "home" }),
  rows: [],
  folders: [folder("root", null, "AGENTS"), folder("all", "root", "Global")],
  docs: [],
  proposals: [],
  offered: [],
  short: [],
  idle: [],
  hooks: [],
  kept: null,
  places: [],
  ...over,
});

const paper = (id: string, inside: string, over: Partial<DocListed> = {}) =>
  docCard(id, inside, { title: id, changedAt: null, ...over });

const skill = (id: string, name: string, over: Partial<Row> = {}) =>
  row(id, { kind: "skill", name, skill: name.split("/")[0], ...over });

const held = (all: FolderRead): (readonly [string, string[]])[] =>
  shelvesOf(all).map(({ name, papers }) => [name, papers.map(({ id }) => id)]);

describe("how far the folder has come", () => {
  const stands = (over: Partial<Stance>) => stageOf(state(over));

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
  const waited = (all: Readonly<Record<string, Partial<Shown>>>, over: Partial<FolderRead> = {}) => {
    const shown = Object.entries(all).map(([id, one]) => [id, doc(one)] as const);
    return waitedIn(
      read({
        rows: shown.map(([id, { kind, level, name, of }]) => row(id, { kind, level, name, everyone: of === "everyone" })),
        docs: shown.map(([id, { of }]) => paper(id, of === "everyone" ? "all" : "home")),
        folders: FOLDERS,
        kept: keptIn(shown.flatMap(([id, one]) => mirroredOf(one, id)) as readonly Told[]),
        places: ["claude", "codex", "agents", "gemini", "copilot"].map(given),
        ...over,
      }),
    );
  };
  const whysOf = (over: Partial<Shown>, more: Partial<FolderRead> = {}) => waited({ a: over }, more).docs[0]?.whys;

  for (const [state, waits] of [
    ["changed-outside", true],
    ["changed-both", true],
    ["missing", true],
    ["in-step", false],
    ["to-write", false],
  ] as const)
    it(`${waits ? "is" : "is not"} there when its file stands as ${state}`, () => {
      assert.deepEqual(whysOf({ places: [place({ state })] }), waits ? ["outside"] : undefined);
    });

  for (const [here, whys] of [
    ["not-agreed", ["approve"]],
    ["waiting", ["apply"]],
    ["contested", ["settle"]],
    ["applied", undefined],
    ["declined", undefined],
  ] as const)
    it(`is ${whys ?? "nothing"} when it is ${here} here`, () => {
      assert.deepEqual(whysOf({ here }), whys);
    });

  it("is to be settled when its mark and its folder say two computers", () => {
    const rows = [row("a", { everyone: false })];
    const inside = (computer: "this" | "everyone") => [folder("root", null, "AGENTS"), folder("home", "root", "This computer", computer)];
    assert.deepEqual(whysOf({ of: "this" }, { rows, folders: inside("this") }), undefined);
    assert.deepEqual(whysOf({ of: "this" }, { rows, folders: inside("everyone") }), ["settle"]);
  });

  it("is told by every reason it has", () => {
    const places = [place({ state: "changed-both" })];
    const proposals = [review({ of: { doc: "a" } })];
    assert.deepEqual(whysOf({ places }, { proposals }), ["outside", "approve"]);
  });

  it("is told of a hook by how it stands", () => {
    const over = { kind: "hook", name: "guard", of: "this", places: [] } as const;
    const said = (state: HookState) => whysOf(over, { hooks: [hook("a", { state })] });
    assert.deepEqual([said("not-agreed"), said("placed-by-agent"), said("waiting")], [["approve"], ["settle"], undefined]);
  });

  it("keeps from being kept up only whom it is for, when it has no file yet", () => {
    const held = (level: string) => {
      const all = waited({ a: { level, places: [] } }, { proposals: [review({ of: { doc: "a" } })] });
      return [keptOf(claude, all), keptOf(gemini, all)];
    };
    assert.deepEqual(held("global"), ["waits", "waits"]);
    assert.deepEqual(held("claude"), ["waits", "kept"]);
    assert.deepEqual(held("shared"), ["kept", "waits"]);
  });

  it("reaches each assistant that reads the file", () => {
    const places = [place({ path: SHARED_PATH, state: "changed-both" })];
    const outside = waited({ a: { kind: "skill", name: "tidy/SKILL.md", places } });
    assert.equal(keptOf(gemini, outside), "outside");
    assert.equal(keptOf(claude, outside), "kept");
    assert.equal(keptOf({ ...gemini, on: false }, outside), "paused");
  });

  it("counts a file made of several documents once", () => {
    const changed = { places: [place({ state: "changed-both" })] };
    const other = { places: [place({ state: "changed-both", path: "{home}/.gemini/shared-style.md" })] };
    assert.equal(filesChanged(waited({ a: changed, b: changed, c: other }).docs), 2);
  });

  it("is not known to be nothing until all is read", () => {
    assert.equal(keptOf(claude, waited({ a: {} })), "kept");
    for (const over of [{ kept: null }, { hooks: null }, { proposalsFailed: "no" }])
      assert.equal(keptOf(claude, waited({ a: {} }, over)), "unknown");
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
    assert.deepEqual(held(read({ folders, docs })), [["Global", ["kept"]]]);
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
    const folders = [
      ...read().folders,
      folder("home", "root", "Mine"),
      folder("claude", "home", "Claude"),
      folder("theirs", "root", "Theirs"),
      folder("claude-there", "theirs", "Claude"),
    ];
    const memory = { key: "m", level: "claude", kind: "memory", name: "m.md", files: [] } as const;
    assert.deepEqual(shelvesOf(read({ folders, offered: [memory] })), [
      { id: "home", name: "Mine", papers: [], awaitsMemory: true },
    ]);
    assert.deepEqual(shelvesOf(read({ folders, offered: [{ ...memory, kind: "rule" }] })), []);
  });
});

describe("the skills nobody used", () => {
  const rows = [
    skill("idle", "idle/SKILL.md"),
    skill("part", "idle/list.md"),
    skill("used", "used/SKILL.md"),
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
  const own = (over: Partial<FolderRead> = {}) =>
    ownSkills(read({ rows, docs, folders, ...over })).map(({ id }) => id);

  it("are looked for in the skills of this computer, each once", () => {
    assert.deepEqual(own(), ["idle", "used"]);
    assert.deepEqual(own({ rows: rows.map((one) => ({ ...one, everyone: true })) }), []);
    assert.deepEqual(own({ docs: rows.map(({ id }) => paper(id, "other")) }), []);
    assert.deepEqual(own({ docs: rows.map(({ id }) => paper(id, "home")) }), ["idle", "used"]);
    assert.deepEqual(own({ state: state({ folder: "root", home: null }) }), []);
  });

  const cases: readonly (readonly [string, Activity | undefined, boolean])[] = [
    ["nobody read", skillActivity(0), true],
    ["somebody read", skillActivity(1), false],
    ["a program may have read unseen", skillActivity(0, { unseen: ["Codex"] }), false],
    ["nobody could look at", quietActivity(), false],
    ["Tisty tells nothing of", undefined, false],
  ];
  for (const [which, given, unused] of cases)
    it(`${unused ? "are" : "are not"} those ${which}`, () =>
      assert.equal(isUnused(given), unused));
});
