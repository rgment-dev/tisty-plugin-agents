import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { refuses } from "../../sdk/simulated.mjs";
import {
  becomes,
  called,
  eventually,
  like,
  nap,
  quiet,
  row,
  sent,
} from "../agents.ts";
import { synced } from "../folder.ts";
import { docsOf } from "../held.ts";
import { shown, sidebar, sidebarAnswers, told } from "../sidebar.ts";

const AT_ONCE = 4;
const HOOKS = 9;
const SLOW_MS = 20;
// More than the kit asks again by itself.
const BUSY_TIMES = 10;
// Longer than the sidebar rests after telling its rows, so one more telling would have come.
const AFTER_MS = 700;

describe("what the sidebar is told", () => {
  it("tells how each of many hooks stands, though Tisty runs four calls at once", async (t) => {
    const names = Array.from({ length: HOOKS }, (_, at) => `hook-${at}`);
    let running = 0;
    const answers = {
      ...sidebarAnswers(undefined, names),
      "tree.show": null,
    };
    const crowded = Object.fromEntries(
      Object.entries(answers).map(([method, answer]) => [
        method,
        async (args: never) => {
          if (running === AT_ONCE) return refuses("busy")();
          running += 1;
          await nap(SLOW_MS);
          running -= 1;
          return typeof answer === "function" ? (answer as (args: never) => unknown)(args) : answer;
        },
      ]),
    );
    const { mine } = await sidebar(t, { answers: crowded });
    await eventually(() => shown(mine) > 0, "it is told");

    const [drawn] = told(mine);
    const said = JSON.stringify(drawn);
    for (const one of names) assert.ok(said.includes(`"id":"${one}","state":"hook-on"`), said);
    assert.ok(!said.includes("hook-failed"));
  });

  it("offers no new rule for an assistant once it is paused, and offers it again once it is back", async (t) => {
    let on = true;
    const kept = () => synced(on ? { on: ["claude", "codex"], off: [] } : {});
    const { mine, changed } = await sidebar(t, {
      answers: { ...kept(), "mirror.list": () => kept()["mirror.list"] },
    });
    const offered = () => JSON.stringify(told(mine).at(-1)).includes('"value":"codex"');
    assert.equal(offered(), true);
    on = false;
    await changed("sync");
    await becomes(offered, false);
    on = true;
    await changed("sync");
    await becomes(offered, true);
  });

  it("is asked to show at start, with the folders and every page of documents", async (t) => {
    const { mine } = await sidebar(t);
    assert.equal(shown(mine), 1);
    assert.deepEqual(sent(mine, "docs.listFolders"), [{}]);
    assert.deepEqual(sent(mine, "docs.list"), [
      { folder: "root", fields: true },
      { folder: "root", fields: true, after: "d2" },
    ]);
    const [drawn] = told(mine);
    assert.equal(drawn?.tree, "agents");
    like(drawn?.rows, [
      {
        kind: "folder",
        id: "g",
        rows: [
          { kind: "section", id: "skills", add: { action: "skill-new" } },
          { kind: "section", id: "rules", add: { action: "rule-new" } },
          {
            kind: "section",
            id: "hooks",
            rows: [{ kind: "doc", id: "guard", state: "hook-warns" }],
          },
          { kind: "section", id: "tisty", rows: [{ kind: "action", id: "tisty-own" }] },
        ],
      },
      {
        kind: "folder",
        id: "mine",
        rows: [
          { kind: "section", id: "skills", add: { action: "skill-new-here" } },
          {
            kind: "section",
            id: "rules-memory",
            rows: [
              { kind: "folder", id: "claude" },
              { kind: "doc", id: "first" },
            ],
          },
        ],
      },
    ]);
    assert.doesNotMatch(JSON.stringify(drawn?.rows), /"old"|"page"/);
  });

  it("offers a new rule alone without ui.open, since the others open the page", async (t) => {
    const { mine } = await sidebar(t, { without: ["ui.open"] });
    const said = JSON.stringify(told(mine).at(-1));
    assert.match(said, /"action":"rule-new"/);
    assert.doesNotMatch(said, /"action":"(?:skill-new|skill-new-here|hook-new)"/);
  });

  it("asks where no hook runs and offers nothing without the permissions", async (t) => {
    const without = ["processes.keep", "agents.hooks", "docs.add", "ui.commands"];
    const { mine } = await sidebar(t, { without });
    assert.deepEqual(called(mine, "processes.list"), []);
    assert.match(JSON.stringify(told(mine)[0]), /\{"kind":"doc","id":"guard"\}/);
    assert.equal(shown(mine), 1);
    assert.ok(!JSON.stringify(told(mine)[0]).includes('"add"'));
  });

  it("shows again when documents or sync change, and on a new look", async (t) => {
    const { mine, changed, worn } = await sidebar(t);
    await changed("tasks");
    await nap(AFTER_MS);
    assert.equal(shown(mine), 1);
    await changed("docs");
    await becomes(() => shown(mine), 2);
    await changed("sync");
    await becomes(() => shown(mine), 3);
    await worn("es");
    await becomes(() => shown(mine), 4);
    assert.ok(JSON.stringify(told(mine)[3]).includes("Todos tus agentes"));
  });

  it("runs once more, and only once, for all that was asked while it ran", async (t) => {
    let free = () => {};
    const held = new Promise<void>((done) => {
      free = done;
    });
    const folders = sidebarAnswers()["docs.listFolders"] as never;
    const { mine, changed } = await sidebar(t, {
      answers: { "docs.listFolders": () => held.then(() => folders) },
    });
    for (let time = 0; time < 3; time += 1) await changed("docs");
    assert.equal(shown(mine), 0);
    free();
    await becomes(() => shown(mine), 2);
    await nap(AFTER_MS);
    assert.equal(shown(mine), 2);
  });

  it("is told again when Tisty was busy with something else", async (t) => {
    let left = BUSY_TIMES;
    const busily = () => {
      if (left === 0) return null;
      left -= 1;
      return refuses("busy")();
    };
    const { mine } = await sidebar(t, { answers: { "tree.show": busily } });
    await becomes(() => shown(mine), 1);
    assert.equal(left, 0);
  });

  it("can be asked again after a reading that failed", async (t) => {
    let broken = true;
    const folders = sidebarAnswers()["docs.listFolders"] as never;
    const { mine, changed } = await sidebar(t, {
      answers: { "docs.listFolders": () => (broken ? refuses("agents-off")() : folders) },
    });
    await nap(AFTER_MS);
    assert.equal(shown(mine), 0);
    broken = false;
    await changed("docs");
    await becomes(() => shown(mine), 1);
  });
});

describe("making something new from the sidebar", () => {
  const made = (agent: string) => ({
    text: `---\nagent: ${agent}\ntitle: ${agent.replace("/rule/", " · ")}\n---\n`,
    leaveTaken: true,
  });
  for (const [choice, agent] of [
    ["claude", "claude/rule/CLAUDE.md"],
    [null, "global/rule/rule.md"],
  ] as const)
    it(`runs rule-new for ${choice} and opens what was made`, async (t) => {
      const { mine, run } = await sidebar(t);
      await run("rule-new", choice);
      assert.deepEqual(sent(mine, "docs.create"), [made(agent)]);
      assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "new-doc" }]);
      await becomes(() => shown(mine), 2);
    });

  it("ends rule-new well and tells the rows when what it made cannot be opened", async (t) => {
    const { mine, run } = await sidebar(t, { answers: { "ui.open": refuses("failed") } });
    const said = await run("rule-new");
    assert.equal(said.ok, true);
    assert.equal(called(mine, "ui.open")[0]?.refused, "failed");
    await becomes(() => shown(mine), 2);
  });

  it("fails rule-new when nothing could be made", async (t) => {
    const { mine, run } = await sidebar(t, {
      answers: { "docs.create": refuses("agents-off") },
    });
    const said = await run("rule-new");
    assert.equal(said.refused?.message, "agents-off");
    assert.deepEqual(called(mine, "ui.open"), []);
  });

  for (const [command, id] of [
    ["skill-new", "skill"],
    ["skill-new-here", "skill-here"],
    ["hook-new", "hook"],
  ] as const) {
    it(`opens the page of the folder at ${id} for ${command}, and makes nothing yet`, async (t) => {
      const { mine, run } = await sidebar(t);
      const said = await run(command);
      assert.equal(said.ok, true);
      assert.deepEqual(sent(mine, "ui.open"), [{ kind: "page", id }]);
      assert.deepEqual(sent(mine, "docs.create"), []);
    });

    it(`fails ${command} when the page does not open`, async (t) => {
      const { run } = await sidebar(t, { answers: { "ui.open": refuses("failed") } });
      assert.equal((await run(command)).refused?.message, "failed");
    });
  }

  it("opens the page at the hooks that can be brought without docs.add", async (t) => {
    const { mine, run } = await sidebar(t, { without: ["docs.add"] });
    assert.equal((await run("hook-new")).ok, true);
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "page", id: "found" }]);
  });

  const unfit = (...rows: ReturnType<typeof row>[]) => ({
    "docs.create": refuses("unfit"),
    "docs.list": { items: docsOf(rows, "mine"), apart: [], next: null },
  });
  const others = [
    row("other", { level: "claude" }),
    row("local", { level: "codex", everyone: false }),
    row("skill", { level: "codex", kind: "skill" }),
  ];

  for (const [choice, level] of [
    ["codex", "codex"],
    [null, "global"],
  ] as const)
    it(`opens the rule that is already there for ${level}, and ends well`, async (t) => {
      const answers = unfit(...others, row("there", { level }));
      const { mine, run } = await sidebar(t, { answers });
      const said = await run("rule-new", choice);
      assert.equal(said.ok, true);
      assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "there" }]);
    });

  it("opens no rule of another assistant, nor one that is not for everyone", async (t) => {
    const { mine, run } = await sidebar(t, { answers: unfit(...others) });
    const said = await run("rule-new", "codex");
    assert.equal(said.refused?.message, "unfit");
    assert.deepEqual(called(mine, "ui.open"), []);
  });

  it("looks for no rule after a refusal other than unfit", async (t) => {
    const answers = {
      ...unfit(row("there", { level: "codex" })),
      "docs.create": refuses("failed"),
    };
    const { mine, run } = await sidebar(t, { answers });
    const listed = called(mine, "docs.list").length;
    const said = await run("rule-new", "codex");
    assert.equal(said.ok, false);
    assert.equal(called(mine, "docs.list").length, listed + 1, "only to name the new one");
    assert.deepEqual(called(mine, "ui.open"), []);
  });

  it("fails when the rule that was there cannot be opened", async (t) => {
    const answers = { ...unfit(row("there", { level: "codex" })), "ui.open": refuses("failed") };
    const { mine, run } = await sidebar(t, { answers });
    const said = await run("rule-new", "codex");
    assert.equal(said.ok, false);
    assert.equal(called(mine, "ui.open")[0]?.refused, "failed");
  });

  it("opens nothing when it was declined or the command is not its own", async (t) => {
    const { mine, held, run } = await sidebar(t);
    held.made = null;
    await run("rule-new", "claude");
    await run("other");
    await quiet(mine);
    assert.deepEqual(called(mine, "ui.open"), []);
  });
});
