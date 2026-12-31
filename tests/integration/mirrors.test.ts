import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AgentDoc, MirrorCard, MirrorPaused } from "tisty-api";
import type { Told } from "../../src/core/mirrors.ts";
import { refuses } from "../../sdk/simulated.mjs";
import { called, DOC, doc, offered, sent, skillDoc } from "../agents.ts";
import { alerted, answered, no } from "../answered.ts";
import { CHECKED, folderPage } from "../folder.ts";
import { sidebar } from "../sidebar.ts";

const kept = {
  mirror: "claude-main",
  of: { doc: "style" },
  way: "both",
  state: "in-step",
  said: "Up to date",
  may: ["run"],
  review: null,
  ends: [],
} as Told as MirrorCard;
const mirrored = (answer: "done" | "waiting" | "declined" = "done") => ({
  "mirror.list": { items: [kept], next: null },
  "mirror.run": { answer, changes: [], more: false },
});
// Where nothing may be brought, looking again only keeps the files up.
const how = { without: ["agents.import"] };
const checked = { "agents.check": { ...CHECKED, folder: null, consented: false } };

describe("the round, once the mirrors keep the files of the assistants", () => {
  for (const [answer, told] of [
    ["done", []],
    ["waiting", ["Some files wait for you to decide. Open their documents and choose which side stays."]],
  ] as const)
    it(`is asked of them from the page, which tells what is left when it answers ${answer}`, async (t) => {
      const { mine, frame, press } = await folderPage(t, { ...checked, ...mirrored(answer) }, how);
      await press("Bring");
      assert.deepEqual(sent(mine, "mirror.run"), [{}]);
      assert.deepEqual(called(mine, "agents.runSync"), []);
      assert.deepEqual(await frame.locator("[role=alert]").allTextContents(), told);
    });

  it("says why on the page when it is denied", async (t) => {
    const answers = { ...checked, ...mirrored(), "mirror.run": no };
    const { mine, frame, press } = await folderPage(t, answers, how);
    await press("Bring");
    assert.equal(called(mine, "mirror.run")[0]?.refused, "denied");
    await alerted(frame);
  });

  it("is asked of them from the menu, and fails there when it is denied", async (t) => {
    const { mine, run } = await sidebar(t, { ...how, answers: mirrored() });
    assert.equal((await run("look-again")).ok, true);
    assert.deepEqual(sent(mine, "mirror.run"), [{}]);
    assert.deepEqual(called(mine, "agents.runSync"), []);
    const shut = await sidebar(t, { ...how, answers: { ...mirrored(), "mirror.run": no } });
    assert.equal((await shut.run("look-again")).refused?.message, "denied");
  });

  it("is of neither while Tisty cannot tell which keeps them, and says why", async (t) => {
    const { mine, frame, press } = await folderPage(t, { ...checked, "mirror.list": refuses("behind") }, how);
    await press("Bring");
    for (const one of ["mirror.run", "agents.runSync"]) assert.deepEqual(called(mine, one), []);
    assert.equal(await frame.locator("[role=alert]").count(), 1);
  });

  for (const [what, answers] of [
    ["there is none", { "mirror.list": { items: [], next: null } }],
    ["the person took them away", { "mirror.list": no }],
  ] as const)
    it(`is the one of before when ${what}`, async (t) => {
      const page = await folderPage(t, { ...checked, ...answers }, how);
      await page.press("Bring");
      assert.deepEqual(sent(page.mine, "agents.runSync"), [{}]);
      const menu = await sidebar(t, { ...how, answers });
      await menu.run("look-again");
      assert.deepEqual(sent(menu.mine, "agents.runSync"), [{}]);
      for (const mine of [page.mine, menu.mine]) assert.deepEqual(called(mine, "mirror.run"), []);
    });
});

const pausing = (paused: readonly MirrorPaused[] = [], answer: "done" | "waiting" = "done") => ({
  "mirror.list": { items: [{ ...kept, paused }], next: null },
  "mirror.pause": { answer, things: [], print: null, review: null },
});
const claude: MirrorPaused = { by: "person", of: null, place: "claude" };
const THEIRS = /You paused this in Tisty's settings/;

describe("pausing, once the mirrors keep the files of the assistants", () => {
  for (const [name, args] of [
    ["Pause Claude", [{ paused: true, place: "claude" }]],
    ["Stop syncing", [{ paused: true }]],
  ] as const)
    it(`is asked of them from the page with «${name}»`, async (t) => {
      const { mine, press } = await folderPage(t, pausing());
      await press(name);
      assert.deepEqual(sent(mine, "mirror.pause"), args);
      assert.deepEqual(called(mine, "agents.setSync"), []);
    });

  it("is told as they have it, and goes on from there", async (t) => {
    const { mine, frame, press } = await folderPage(t, pausing([claude]));
    assert.equal(await offered(frame, "Pause Claude"), false);
    await press("Resume Claude");
    assert.deepEqual(sent(mine, "mirror.pause"), [{ paused: false, place: "claude" }]);
  });

  it("says that the person paused it in Settings when it does not go on", async (t) => {
    const { frame, press } = await folderPage(t, pausing([claude], "waiting"));
    await press("Resume Claude");
    assert.match((await frame.locator("[role=alert]").allTextContents()).join(), THEIRS);
  });

  it("is read again when one of its places fails, and tells what went on before", async (t) => {
    let isFirst = true;
    const { mine, press } = await folderPage(t, {
      ...pausing(),
      "agents.check": { ...CHECKED, agents: [{ id: "codex", name: "Codex", on: true }] },
      "mirror.pause": () => {
        if (!isFirst) return refuses("failed")();
        isFirst = false;
        return pausing()["mirror.pause"];
      },
    });
    const before = called(mine, "mirror.list").length;
    await press("Pause Codex");
    assert.equal(called(mine, "mirror.pause").length, 2);
    assert.ok(called(mine, "mirror.list").length > before);
  });

  it("says why it is denied, on the page and from the menu", async (t) => {
    const answers = { ...pausing(), "mirror.pause": no };
    const { mine, frame, press } = await folderPage(t, answers);
    await press("Pause Claude");
    assert.equal(called(mine, "mirror.pause")[0]?.refused, "denied");
    await alerted(frame);
    const menu = await sidebar(t, { answers });
    assert.equal((await menu.run("agent-pause", null, "claude")).refused?.message, "denied");
  });

  it("leaves out the places Tisty has none of, and fails when it has none at all", async (t) => {
    const only = (there: readonly string[]) => ({
      ...pausing(),
      "mirror.pause": ({ place }: { place?: string }) =>
        there.includes(place ?? "") ? pausing()["mirror.pause"] : refuses("missing")(),
    });
    const { mine, run } = await sidebar(t, { answers: only(["agents"]) });
    assert.equal((await run("agent-pause", null, "codex")).ok, true);
    assert.deepEqual(sent(mine, "mirror.pause"), [
      { paused: true, place: "codex" },
      { paused: true, mirror: "codex-skills", place: "agents" },
      { paused: true, mirror: "all-skills", place: "agents" },
    ]);
    const none = await sidebar(t, { answers: only([]) });
    assert.equal((await none.run("agent-pause", null, "codex")).refused?.message, "missing");
  });

  it("is the one of before while Tisty does not tell the pauses", async (t) => {
    const { mine, press } = await folderPage(t, { "mirror.list": { items: [kept], next: null } });
    await press("Pause Claude");
    assert.deepEqual(sent(mine, "agents.setSync"), [{ on: false, agent: "claude" }]);
    assert.deepEqual(called(mine, "mirror.pause"), []);
  });
});

describe("whether a document applies here, once the mirrors keep it", () => {
  const still: MirrorPaused = { by: "person", of: { doc: DOC }, place: null };
  const setHere = (shown: AgentDoc, paused: readonly MirrorPaused[] = []) =>
    [{ shown }, pausing(paused)] as const;

  it("is a pause of it alone for a rule, and goes on the same way", async (t) => {
    const waits = await answered(t, ...setHere(doc({ here: "waiting" })));
    await waits.press("Not on this computer");
    assert.deepEqual(sent(waits.mine, "mirror.pause"), [{ paused: true, of: { doc: DOC } }]);
    const back = await answered(t, ...setHere(doc({ here: "applied" }), [still]));
    await back.press("Apply here");
    assert.deepEqual(sent(back.mine, "mirror.pause"), [{ paused: false, of: { doc: DOC } }]);
    for (const { mine } of [waits, back]) assert.deepEqual(called(mine, "agents.setHere"), []);
  });

  it("says why it is denied", async (t) => {
    const answers = { ...pausing([still]), "mirror.pause": no };
    const { frame, press } = await answered(t, { shown: doc({ here: "applied" }) }, answers);
    await press("Apply here");
    await alerted(frame);
  });

  it("is asked of the person for a skill, and for what waits for its first yes", async (t) => {
    const skill = await answered(t, ...setHere(skillDoc({ here: "applied" })));
    await skill.press("Take it out of this computer");
    const waits = await answered(t, ...setHere(doc({ here: "waiting" })));
    await waits.press("Apply here");
    assert.deepEqual(sent(skill.mine, "agents.setHere"), [{ id: DOC, here: false }]);
    assert.deepEqual(sent(waits.mine, "agents.setHere"), [{ id: DOC, here: true }]);
    for (const { mine } of [skill, waits]) assert.deepEqual(called(mine, "mirror.pause"), []);
  });
});
