import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { refuses } from "../../sdk/simulated.mjs";
import { becomes, called, folder, row, sent, skillMeter, state } from "../agents.ts";
import { shown, sidebar, told } from "../sidebar.ts";

const asks = [
  ["sync-all", undefined, "agents.setSync", { on: true }],
  ["sync-stop", undefined, "agents.setSync", { on: false }],
  ["look-again", undefined, "agents.openImport", { again: true }],
  ["import", undefined, "agents.openImport", {}],
  ["agent-pause", "claude", "agents.setSync", { on: false, agent: "claude" }],
  ["agent-resume", "claude", "agents.setSync", { on: true, agent: "claude" }],
] as const;

describe("the menu of the folder", () => {
  for (const [command, agent, method, args] of asks) {
    it(`asks ${method} for ${command}, and tells the rows again`, async (t) => {
      const { mine, run } = await sidebar(t);
      const said = await run(command, null, agent);
      assert.equal(said.ok, true);
      assert.deepEqual(sent(mine, method), [args]);
      await becomes(() => shown(mine), 2);
    });

    it(`fails ${command} when Tisty denies it`, async (t) => {
      const { run } = await sidebar(t, { answers: { [method]: refuses("denied") } });
      assert.equal((await run(command, null, agent)).ok, false);
    });
  }

  it("only keeps the files up on looking again where it may not bring any", async (t) => {
    const { mine, run } = await sidebar(t, { without: ["agents.import"] });
    await run("look-again");
    assert.deepEqual(sent(mine, "agents.runSync"), [{}]);
    assert.deepEqual(called(mine, "agents.openImport"), []);
  });

  it("hides what brings files where that is not allowed, and only there", async (t) => {
    const shut = await sidebar(t, { without: ["agents.import"] });
    assert.deepEqual(sent(shut.mine, "ui.setItems"), [
      { items: [{ kind: "bar", id: "import", hidden: true }] },
    ]);
    const { mine } = await sidebar(t);
    assert.deepEqual(called(mine, "ui.setItems"), []);
  });

  it("says why it could not look again where it may not bring any", async (t) => {
    const { mine, run } = await sidebar(t, {
      without: ["agents.import"],
      answers: { "agents.runSync": refuses("denied") },
    });
    assert.equal((await run("look-again")).refused?.message, "denied");
    assert.equal(called(mine, "agents.runSync")[0]?.refused, "denied");
  });

  it("tells the rows all the same when Tisty does not let it hide that", async (t) => {
    const { mine } = await sidebar(t, {
      without: ["agents.import"],
      answers: { "ui.setItems": refuses("denied") },
    });
    assert.equal(called(mine, "ui.setItems")[0]?.refused, "denied");
    assert.equal(shown(mine), 1);
  });

  it("turns no assistant when none is named, and opens where each one is", async (t) => {
    for (const command of ["agent-pause", "agent-resume"]) {
      const { mine, run } = await sidebar(t);
      await run(command);
      assert.deepEqual(called(mine, "agents.setSync"), []);
      assert.deepEqual(sent(mine, "ui.open"), [{ kind: "settings", section: "agents" }]);
    }
  });
});

const waits = {
  "agents.check": () => state({ home: "mine" }),
  "agents.list": {
    items: [
      row("tidy", { kind: "skill", name: "tidy/SKILL.md", skill: "tidy", level: "shared" }),
      row("first", { kind: "skill", name: "plan/SKILL.md", skill: "plan", everyone: false }),
    ],
    next: null,
  },
  "agents.getMeters": {
    hooks: [],
    skills: [skillMeter({ name: "plan", uses: 0 })],
    countsSkills: true,
  },
  "agents.getWaiting": { files: null, fresh: 0, memories: ["claude"] },
  "agents.getReaders": {
    readers: [],
    short: [
      { id: "tidy", name: "tidy", left: false, readers: [] },
      { id: "old", name: "old", left: true, readers: [] },
    ],
  },
  "docs.listFolders": {
    items: [folder("g", "root", "Global"), folder("mine", "root"), folder("claude", "mine")],
    next: null,
  },
};
const rowOf = (id: string, name: string) =>
  JSON.stringify({ kind: "action", id, note: { id: "count", name } });

describe("the rows that lead somewhere", () => {
  it("say the skills to review, the ones not used, the memory to bring and what is Tisty's own", async (t) => {
    const { mine } = await sidebar(t, { answers: waits });
    const said = JSON.stringify(told(mine).at(-1));
    for (const one of [
      rowOf("skills-short", "1"),
      rowOf("skills-idle", "1"),
      JSON.stringify({ kind: "action", id: "tisty-own", state: "own-off" }),
      JSON.stringify({ kind: "action", id: "import", note: { id: "memory-waiting" } }),
    ])
      assert.ok(said.includes(one), `${one} in ${said}`);
  });

  it("are left out where nothing waits or what tells it is denied", async (t) => {
    const { mine } = await sidebar(t);
    const said = JSON.stringify(told(mine).at(-1));
    assert.ok(!/skills-short|skills-idle|"import"/.test(said), said);
    const no = refuses("denied");
    const shut = await sidebar(t, {
      answers: {
        ...waits,
        "agents.getMeters": no,
        "agents.getWaiting": no,
        "agents.getReaders": no,
      },
    });
    assert.equal(shown(shut.mine), 1);
    const denied = JSON.stringify(told(shut.mine).at(-1));
    assert.ok(!/skills-short|skills-idle|"import"/.test(denied), denied);
  });

  it("offer nothing that could not be opened or brought", async (t) => {
    const { mine } = await sidebar(t, { answers: waits, without: ["ui.open", "agents.import"] });
    assert.ok(!JSON.stringify(told(mine).at(-1)).includes('"kind":"action"'));
  });

  for (const [command, at] of [
    ["skills-short", { kind: "page", id: "short" }],
    ["skills-idle", { kind: "page", id: "idle" }],
    ["tisty-own", { kind: "settings", section: "agents" }],
  ] as const) {
    it(`open where ${command} goes`, async (t) => {
      const { mine, run } = await sidebar(t);
      assert.equal((await run(command)).ok, true);
      assert.deepEqual(sent(mine, "ui.open"), [at]);
    });

    it(`fail ${command} when it does not open`, async (t) => {
      const { run } = await sidebar(t, { answers: { "ui.open": refuses("failed") } });
      assert.equal((await run(command)).refused?.message, "failed");
    });
  }
});
