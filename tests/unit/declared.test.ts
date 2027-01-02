import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { TreeRow } from "tisty-api";
import { ASKS, IDLE } from "../../src/core/folder.ts";
import type { Row } from "../../src/core/held.ts";
import { seatsOf } from "../../src/core/hook-seats.ts";
import { hookState, MOST_BYTES, MOST_LEVELS, MOST_ROWS, type Seen, type SeenHook, treeOf } from "../../src/core/tree.ts";
import { registered, GIVEN as GAVE, wholeSaid } from "../hooked.ts";
import { docCard, folder, row, slowActivity, state } from "../samples.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const { contributes, permissions } = JSON.parse(read("manifest.json"));
const [tree] = contributes.trees;
const ids = (all: readonly { id: string }[]) => all.map((one) => one.id);

const GIVEN = [
  "agents.hooks",
  "agents.read",
  "docs.locked",
  "docs.read",
  "events.hear",
  "mcp.guide",
  "platform.wsl",
  "ui.bars",
  "ui.cards",
  "ui.commands",
  "ui.copy",
  "ui.open",
  "ui.trees",
];
// What Tisty takes as given by whoever had given those: it asks for any other, and the plugin stays closed until then.
const CARRIED = [
  "files.read",
  "mirror.obeyed",
  "mirror.runnable",
  "processes.keep",
  "store.own",
];
// These too, but only for the AGENTS folder: for all of Tisty they are asked for anew.
const CARRIED_IN_AGENTS = [
  "activity.read",
  "docs.add",
  "docs.organize",
  "history.read",
  "history.restore",
  "mirror.in",
  "mirror.out",
  "reviews.read",
];

interface Asked {
  readonly id: string;
  readonly root?: string;
  readonly required?: boolean;
}

// It does without these, so Tisty leaves them off and they are asked for once used.
const NEW = ["device.programs", "processes.run", "settings.state"];

const askedAnew = (all: readonly Asked[]): Asked[] =>
  all.filter(({ id, root }) =>
    CARRIED_IN_AGENTS.includes(id)
      ? root !== "agents"
      : !GIVEN.includes(id) && !CARRIED.includes(id),
  );

const SAID = wholeSaid({ "hook-agents": ["claude-code", "codex"] });
const ON = registered(SAID, null, GAVE);
const seen = (its: Row, known = ON): SeenHook => ({ row: its, seats: seatsOf(SAID, known, null), seconds: 10 });

const KINDS = ["rule", "skill", "hook"] as const;
const THEIRS = [
  row("their-rule", { everyone: false }),
  row("their-memory", { everyone: false, kind: "memory" }),
];
const levelsOf = (kind: string) => ["global", "claude", kind === "skill" ? "shared" : "codex"];
const full = (own: Seen["own"] = "on", idleFirst = false) =>
  treeOf({
    state: state({ home: "mine", folder: "root" }),
    own,
    rows: [
      ...KINDS.flatMap((kind) =>
        levelsOf(kind).flatMap((level) => [
          row(`${kind}-${level}`, { kind, level }),
          row(`${kind}-${level}-here`, { kind, level, everyone: false }),
        ]),
      ),
      ...THEIRS,
    ],
    hooks: [seen(row("guard", { kind: "hook" }))],
    folders: [folder("g", "root", "Global"), folder("mine", "root"), folder("claude", "mine"), folder("theirs", "root")],
    docs: [
      ...KINDS.flatMap((kind) =>
        levelsOf(kind).map((level) => docCard(`${kind}-${level}-here`, "mine")),
      ),
      ...THEIRS.map(({ id }) => docCard(id, "theirs")),
    ],
    home: "mine",
    makes: { rules: true, skills: true, hooks: true },
    forAll: "All your agents",
    opens: true,
    brings: true,
    short: 2,
    idle: [row("skill-claude-here", { kind: "skill", level: "claude", everyone: false })],
    idleFirst,
    memories: ["claude"],
  });

const every = (rows: readonly TreeRow[]): TreeRow[] =>
  rows.flatMap((one) => [one, ...(one.rows ? every(one.rows) : [])]);

describe("what the manifest declares", () => {
  it("covers every section, action, state and note a row may name", () => {
    const rows = [...every(full()), ...every(full("on", true))];
    const sections = rows.flatMap((one) => (one.kind === "section" ? [one.id] : []));
    const actions = rows.flatMap((one) =>
      one.kind === "action" ? [one.id] : one.add ? [one.add.action] : [],
    );
    const notes = rows.flatMap((one) => (one.note ? [one.note.id] : []));
    assert.deepStrictEqual([...new Set(sections)].sort(), ids(tree.sections).sort());
    assert.deepStrictEqual([...new Set(actions)].sort(), ids(tree.actions).sort());
    assert.deepStrictEqual([...new Set(notes)].sort(), ids(tree.notes).sort());
    const one = seen(row("h", { kind: "hook" }));
    const states = [
      hookState(one),
      hookState({ ...one, counted: slowActivity() }),
      hookState({ ...one, seats: null }),
      hookState(seen(row("h"), GAVE)),
      hookState({ ...one, seats: seatsOf({ ...SAID, trigger: null }, GAVE, null) }),
      ...(["on", "asks", "off"] as const).flatMap((own) =>
        every(full(own)).flatMap((one) => (one.kind === "action" && one.state ? [one.state] : [])),
      ),
    ];
    assert.deepStrictEqual(states.sort(), ids(tree.states).sort());
  });

  it("runs a command for each action, titled in each language", () => {
    const commands = ids(contributes.commands).sort();
    const run = [...tree.actions, ...contributes.bars].map(
      (one: { command: string }) => one.command,
    );
    assert.deepStrictEqual([...new Set(run)].sort(), commands);
    for (const tongue of ["en", "es", "fr"]) {
      const said = JSON.parse(read(`locales/${tongue}.json`));
      assert.deepStrictEqual(Object.keys(said.commands).sort(), commands, tongue);
      if (tongue === "en") continue;
      assert.deepStrictEqual(Object.keys(said.bars).sort(), ids(contributes.bars).sort(), tongue);
      assert.deepStrictEqual(
          Object.keys(said.trees.agents.actions).sort(),
          ids(tree.actions).sort(),
          tongue,
        );
    }
  });

  it("lets its commands open the page at every window it has", () => {
    assert.deepStrictEqual([...tree.opens].sort(), [...ASKS, IDLE].sort());
  });

  it("tells as much as Tisty takes at once, and no more", () => {
    const { tree_rows, tree_bytes, tree_levels } = JSON.parse(read("sdk/rules.json")).limits;
    assert.deepEqual([MOST_ROWS, MOST_BYTES, MOST_LEVELS], [tree_rows, tree_bytes, tree_levels]);
  });

  it("asks for nothing that would have the person answer again as it is updated", () => {
    assert.deepStrictEqual(askedAnew(permissions).filter((one) => one.required), []);
    assert.deepStrictEqual(ids(askedAnew(permissions)).sort(), NEW);
    const all = [...CARRIED, ...CARRIED_IN_AGENTS].map((id) => ({ id }));
    assert.deepStrictEqual(ids(askedAnew(all)), CARRIED_IN_AGENTS);
    assert.deepStrictEqual(askedAnew(all.map((one) => ({ ...one, root: "agents" }))), []);
    assert.deepStrictEqual(ids(askedAnew([{ id: "processes.run", root: "agents" }])), [
      "processes.run",
    ]);
  });

  it("leaves to the person whether locked documents are read", () => {
    const locked = permissions.find((one: { id: string }) => one.id === "docs.locked");
    assert.equal(locked.required, false);
  });
});

describe("the package built", () => {
  for (const name of ["manifest.json", "locales/en.json", "locales/es.json", "locales/fr.json"])
    it(`carries ${name} as it is kept`, () => assert.equal(read(`package/${name}`), read(name)));
});
