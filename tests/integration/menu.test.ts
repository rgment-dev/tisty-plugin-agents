import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ItemChange } from "tisty-api";
import { type Answers, refuses } from "../../sdk/simulated.mjs";
import { activityBy, becomes, called, doc, filesIn, folder, gave, gives, row, sent, skillActivity } from "../agents.ts";
import { synced } from "../folder.ts";
import { docsOf } from "../held.ts";
import { SYNCED_PLACES } from "../../src/core/suggested.ts";
import { mirroredOf } from "../mirrored.ts";
import { shown, sidebar, told } from "../sidebar.ts";

const asks = [
  ["sync-all", undefined, "mirror.pause", { paused: false }],
  ["sync-stop", undefined, "mirror.pause", { paused: true }],
  ["look-again", undefined, "ui.open", { kind: "page", id: "bring-new" }],
  ["import", undefined, "ui.open", { kind: "page", id: "bring" }],
  ["agent-pause", "claude", "mirror.pause", { paused: true, place: "claude" }],
  ["agent-resume", "claude", "mirror.pause", { paused: false, place: "claude" }],
] as const;

const kept = {
  "mirror.list": { items: mirroredOf(doc()), next: null },
  ...filesIn({ "claude/rules/plain.md": "Be brief\n" }),
};

describe("the menu of the folder", () => {
  for (const [command, folder, method, args] of asks) {
    it(`asks ${method} for ${command}, and tells the rows again`, async (t) => {
      const { mine, run } = await sidebar(t, { answers: kept });
      const said = await run(command, null, folder);
      assert.equal(said.ok, true);
      assert.deepEqual(sent(mine, method), [args]);
      await becomes(() => shown(mine), 2);
    });

    it(`fails ${command} when Tisty denies it`, async (t) => {
      const { run } = await sidebar(t, { answers: { ...kept, [method]: refuses("denied") } });
      assert.equal((await run(command, null, folder)).ok, false);
    });
  }

  it("only keeps the files up on looking again where it may not bring any", async (t) => {
    const { mine, run } = await sidebar(t, { answers: kept, without: ["files.read"] });
    await run("look-again");
    assert.deepEqual(sent(mine, "mirror.run"), [{}]);
    assert.deepEqual(called(mine, "ui.open"), []);
  });

  it("has them say yes to what the files say once it may come to Tisty, and not again after", async (t) => {
    const keeping = (way: "out" | "both") => ({
      ...kept,
      ...gives("claude"),
      "mirror.list": { items: mirroredOf(doc()).map((one) => ({ ...one, way })), next: null },
      "mirror.set": { answer: "done" as const, changes: [], mirrors: [], more: false },
    });
    const wayIn = async (way: "out" | "both", ...lacked: readonly string[]) => {
      const { mine, run } = await sidebar(t, { answers: keeping(way), without: ["files.read", ...lacked] });
      await run("look-again");
      return sent(mine, "mirror.set").flatMap((one) => (one as { mirrors: readonly { way: string }[] }).mirrors.map((each) => each.way));
    };
    assert.deepEqual([...new Set(await wayIn("out"))], ["both"]);
    assert.deepEqual(await wayIn("both"), []);
    assert.deepEqual(await wayIn("out", "mirror.in"), []);
  });

  it("has them let a folder be looked in before it opens, and opens nothing on a no", async (t) => {
    const asked = [{ kind: "folder", uses: ["read"], suggest: [{ place: "claude", at: SYNCED_PLACES[0].at }] }];
    const gives = (answer: "done" | "declined") => ({ ...gave("claude"), "places.ask": { answer, items: [] } });
    const { mine, run } = await sidebar(t, { answers: gives("done") });
    await run("import");
    assert.deepEqual(sent(mine, "places.ask"), asked);
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "page", id: "bring" }]);
    const shut = await sidebar(t, { answers: gives("declined") });
    await shut.run("import");
    assert.deepEqual(called(shut.mine, "ui.open"), []);
  });

  const goes = (mine: Parameters<typeof told>[0]) =>
    Object.fromEntries(
      (sent(mine, "ui.setItems").at(-1) as { items: readonly ItemChange[] }).items.map(({ id, hidden, folders }) => [
        id,
        folders ?? !hidden,
      ]),
    );
  const NOT_KEPT = { "sync-all": true, "sync-stop": false, "look-again": true, "agent-pause": [], "agent-resume": [] };
  const ON = { ...NOT_KEPT, "sync-all": false, "sync-stop": true, import: ["claude"], "agent-pause": ["claude"] };
  const pausedIn = (place: string | null) => ({
    "mirror.list": {
      items: mirroredOf(doc()).map((one) => ({ ...one, paused: [{ by: "plugin" as const, of: null, place }] })),
      next: null,
    },
  });
  const here = { ...kept, ...gave("claude") };

  it("says which options go and in which folders, once for as long as nothing changes", async (t) => {
    const { mine, changed } = await sidebar(t, { answers: here });
    assert.deepEqual(goes(mine), ON);
    await changed("docs");
    assert.equal(sent(mine, "ui.setItems").length, 1);
  });

  for (const [name, answers, said] of [
    ["nothing is kept yet", { "mirror.list": { items: [], next: null } }, { ...NOT_KEPT, import: ["claude"] }],
    ["all is stopped", pausedIn(null), { ...NOT_KEPT, import: ["claude"] }],
    ["an assistant is paused", pausedIn("claude"), { ...ON, "agent-pause": [], "agent-resume": ["claude"] }],
  ] as const)
    it(`says others where ${name}`, async (t) => {
      const { mine } = await sidebar(t, { answers: { ...here, ...answers } });
      assert.deepEqual(goes(mine), said);
    });

  it("says it again when what is kept stands another way, whoever paused it", async (t) => {
    let now: Answers = here;
    const answers: Answers = { ...here, "mirror.list": () => now["mirror.list"] as never };
    const { mine, page } = await sidebar(t, { answers });
    assert.deepEqual(goes(mine), ON);
    now = pausedIn("claude");
    await mine.change(page, "mirror.list", now["mirror.list"] as never);
    await becomes(() => sent(mine, "ui.setItems").length, 2);
    assert.deepEqual(goes(mine), { ...ON, "agent-pause": [], "agent-resume": ["claude"] });
  });

  it("takes out what brings files where that is not allowed", async (t) => {
    for (const lacked of ["files.read", "ui.open", "docs.add"]) {
      const { mine } = await sidebar(t, { answers: here, without: [lacked] });
      assert.deepEqual(goes(mine), { ...ON, import: [] });
    }
  });

  it("takes out what syncs and pauses without mirror.out, and looking again once it could do nothing", async (t) => {
    const without = async (...lacked: readonly string[]) => {
      const { mine } = await sidebar(t, { answers: here, without: ["mirror.out", ...lacked] });
      return mine;
    };
    const SHUT = { ...ON, "sync-stop": false, "agent-pause": [] };
    assert.deepEqual(goes(await without()), SHUT);
    assert.deepEqual(goes(await without("files.read")), { ...SHUT, import: [], "look-again": false });
    assert.deepEqual(called(await without("ui.commands"), "ui.setItems"), []);
  });

  it("is kept where the rows are not drawn", async (t) => {
    const { mine } = await sidebar(t, { answers: here, without: ["ui.trees"] });
    assert.deepEqual(goes(mine), ON);
    assert.equal(shown(mine), 0);
  });

  it("says why it could not look again where it may not bring any", async (t) => {
    const { mine, run } = await sidebar(t, {
      without: ["files.read"],
      answers: { ...kept, "mirror.run": refuses("denied") },
    });
    assert.equal((await run("look-again")).refused?.message, "denied");
    assert.equal(called(mine, "mirror.run")[0]?.refused, "denied");
  });

  it("tells the rows all the same when Tisty does not take it, or does not let the mirrors be heard", async (t) => {
    const deaf = await sidebar(t, { answers: { ...here, "live.watch": refuses("denied") } });
    assert.equal(called(deaf.mine, "live.watch")[0]?.refused, "denied");
    assert.equal(shown(deaf.mine), 1);
    const { mine } = await sidebar(t, {
      answers: { "ui.setItems": refuses("denied") },
    });
    assert.equal(called(mine, "ui.setItems")[0]?.refused, "denied");
    assert.equal(shown(mine), 1);
  });

  it("turns no assistant in a folder of none, and opens where each one is", async (t) => {
    for (const [command, folder] of [["agent-pause"], ["agent-resume", "g"]]) {
      const { mine, run } = await sidebar(t);
      await run(command, null, folder);
      assert.deepEqual(called(mine, "mirror.pause"), []);
      assert.deepEqual(sent(mine, "ui.open"), [{ kind: "settings", section: "agents" }]);
    }
  });
});

const waits = {
  "docs.list": {
    items: docsOf([
      row("tidy", { kind: "skill", name: "tidy/SKILL.md", skill: "tidy", level: "shared" }),
      row("old", { kind: "skill", name: "old/SKILL.md", skill: "old", level: "shared" }),
      row("first", { kind: "skill", name: "plan/SKILL.md", skill: "plan", everyone: false }),
    ], "mine"),
    apart: [],
    next: null,
  },
  "activity.get": activityBy(() => skillActivity(0)),
  ...synced(),
  ...filesIn({ "claude/projects/one/memory/likes.md": "Tabs\n" }),
  "store.getAll": ({ key = "" }: { key?: string }) => ({
    items: key === "left-short" ? [{ key, of: { doc: "old" }, value: true, synced: false }] : [],
    next: null,
  }),
  "docs.listFolders": {
    items: [
      folder("root", null, "AGENTS"),
      folder("g", "root", "Global"),
      folder("mine", "root", "This computer", "this"),
      folder("claude", "mine", "Claude", "this"),
    ],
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
        "activity.get": no,
        "files.list": no,
        "places.list": no,
      },
    });
    assert.equal(shown(shut.mine), 1);
    const denied = JSON.stringify(told(shut.mine).at(-1));
    assert.ok(!/skills-short|skills-idle|"import"/.test(denied), denied);
  });

  it("offer nothing that could not be opened or brought", async (t) => {
    const { mine } = await sidebar(t, { answers: waits, without: ["ui.open"] });
    const rows = JSON.stringify(told(mine).at(-1)).match(/"kind":"action","id":"[^"]+"/g);
    assert.deepEqual(rows, ['"kind":"action","id":"skills-idle"']);
  });

  for (const [command, at] of [
    ["skills-short", { kind: "page", id: "short" }],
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

describe("the row of the skills nobody used", () => {
  const FIRST = '{"kind":"section","id":"skills-idle","rows":[{"kind":"doc","id":"first"';
  const isFirst = (mine: Parameters<typeof told>[0]) => {
    const said = JSON.stringify(told(mine).at(-1));
    const says = said.includes('"id":"count-first"');
    assert.equal(said.includes(FIRST), says, said);
    return says;
  };

  it("puts them first at a click, stays so when the rows are told again, and puts them back at another", async (t) => {
    const { mine, run, changed } = await sidebar(t, { answers: waits });
    assert.equal(isFirst(mine), false);
    assert.equal((await run("skills-idle")).ok, true);
    assert.equal(isFirst(mine), true);
    await changed("docs");
    assert.equal(isFirst(mine), true);
    assert.equal((await run("skills-idle")).ok, true);
    assert.equal(isFirst(mine), false);
    assert.deepEqual(sent(mine, "ui.open"), []);
  });

  it("goes back by itself once none is left, and finds a new one in its place", async (t) => {
    let uses = 0;
    const { mine, run, changed } = await sidebar(t, {
      answers: { ...waits, "activity.get": activityBy(() => skillActivity(uses)) },
    });
    await run("skills-idle");
    assert.equal(isFirst(mine), true);
    uses = 3;
    await changed("docs");
    assert.ok(!JSON.stringify(told(mine).at(-1)).includes("skills-idle"));
    assert.equal((await run("skills-idle")).ok, true);
    uses = 0;
    await changed("docs");
    assert.equal(isFirst(mine), false);
  });

  it("stays as it was when Tisty does not take the rows", async (t) => {
    let isDenied = false;
    const { mine, run, changed } = await sidebar(t, {
      answers: { ...waits, "tree.show": () => (isDenied ? refuses("denied")() : null) },
    });
    isDenied = true;
    assert.equal((await run("skills-idle")).refused?.message, "denied");
    isDenied = false;
    await changed("docs");
    assert.equal(isFirst(mine), false);
  });
});
