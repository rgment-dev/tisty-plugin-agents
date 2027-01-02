import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MirrorCard, MirrorEnd, MirrorPaused } from "tisty-api";
import { SYNCED_PLACES } from "../../src/core/suggested.ts";
import type { Told } from "../../src/core/mirrors.ts";
import { refuses } from "../../sdk/simulated.mjs";
import type { Shown } from "../shown.ts";
import { mirroredOf, rivalId } from "../mirrored.ts";
import { called, DOC, doc, folder, gave, offered, row, sent, skillDoc } from "../agents.ts";
import { alerted, answered, no } from "../answered.ts";
import { folderPage, UNBROUGHT } from "../folder.ts";
import { listed } from "../held.ts";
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
const END: MirrorEnd = {
  to: { place: "claude", file: "CLAUDE.md" },
  part: null,
  state: "in-step",
  against: null,
  rivals: [],
  changedAt: null,
  said: "",
  stopped: null,
};
const mirrored = (answer: "done" | "waiting" | "declined" = "done") => ({
  "mirror.list": { items: [kept], next: null },
  "mirror.run": { answer, changes: [], more: false },
});
const ASKS = [{ kind: "folder", uses: ["out", "obeyed", "in"], suggest: SYNCED_PLACES }];
// Where nothing may be brought, looking again only keeps the files up.
const how = { without: ["files.read"] };

describe("the round, once the mirrors keep the files of the assistants", () => {
  for (const [answer, told] of [
    ["done", []],
    ["waiting", ["Some files wait for you to decide. Open their documents and choose which side stays."]],
  ] as const)
    it(`is asked of them from the page, which tells what is left when it answers ${answer}`, async (t) => {
      const { mine, frame, press } = await folderPage(t, { ...UNBROUGHT, ...mirrored(answer) }, how);
      await press("Bring");
      assert.deepEqual(sent(mine, "mirror.run"), [{}]);
      assert.deepEqual(called(mine, "places.ask"), []);
      assert.deepEqual(await frame.locator("[role=alert]").allTextContents(), told);
    });

  it("says why on the page when it is denied", async (t) => {
    const answers = { ...UNBROUGHT, ...mirrored(), "mirror.run": no };
    const { mine, frame, press } = await folderPage(t, answers, how);
    await press("Bring");
    assert.equal(called(mine, "mirror.run")[0]?.refused, "denied");
    await alerted(frame);
  });

  it("is asked of them from the menu, and fails there when it is denied", async (t) => {
    const { mine, run } = await sidebar(t, { ...how, answers: mirrored() });
    assert.equal((await run("look-again")).ok, true);
    assert.deepEqual(sent(mine, "mirror.run"), [{}]);
    assert.deepEqual(called(mine, "places.ask"), []);
    const shut = await sidebar(t, { ...how, answers: { ...mirrored(), "mirror.run": no } });
    assert.equal((await shut.run("look-again")).refused?.message, "denied");
  });

  it("is of neither while Tisty cannot tell which keeps them, and says why", async (t) => {
    const { mine, frame, press } = await folderPage(t, { ...UNBROUGHT, "mirror.list": refuses("behind") }, how);
    await press("Bring");
    for (const one of ["mirror.run", "places.ask"]) assert.deepEqual(called(mine, one), []);
    assert.equal(await frame.locator("[role=alert]").count(), 1);
  });

  for (const [what, answers] of [
    ["there is none", { "mirror.list": { items: [], next: null } }],
    ["the person took them away", { "mirror.list": no }],
  ] as const)
    it(`asks for the folders of the assistants when ${what}`, async (t) => {
      const page = await folderPage(t, { ...UNBROUGHT, ...answers }, how);
      await page.press("Bring");
      assert.deepEqual(sent(page.mine, "places.ask"), ASKS);
      const menu = await sidebar(t, { ...how, answers });
      await menu.run("look-again");
      assert.deepEqual(sent(menu.mine, "places.ask"), ASKS);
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
      ...gave("codex"),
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
      "docs.listFolders": {
        items: [folder("root", null, "AGENTS"), folder("codex", "root", "Codex")],
        next: null,
      },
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

  it("is asked of them too while Tisty does not tell the pauses", async (t) => {
    const { mine, press } = await folderPage(t, { "mirror.list": { items: [kept], next: null } });
    await press("Pause Claude");
    assert.deepEqual(sent(mine, "mirror.pause"), [{ paused: true, place: "claude" }]);
  });
});

describe("whether a document applies here, once the mirrors keep it", () => {
  const still: MirrorPaused = { by: "person", of: { doc: DOC }, place: null };
  const setHere = (shown: Shown) =>
    [{ shown }, { ...pausing(), "mirror.list": { items: mirroredOf(shown), next: null } }] as const;

  it("is a pause of it alone for a rule, and goes on the same way", async (t) => {
    const waits = await answered(t, ...setHere(doc({ here: "waiting" })));
    await waits.press("Not on this computer");
    assert.deepEqual(sent(waits.mine, "mirror.pause"), [{ paused: true, of: { doc: DOC } }]);
    const back = await answered(t, ...setHere(doc({ here: "declined" })));
    await back.press("Apply here");
    assert.deepEqual(sent(back.mine, "mirror.pause"), [{ paused: false, of: { doc: DOC } }]);
  });

  it("says why it is denied", async (t) => {
    const answers = { ...pausing([still]), "mirror.pause": no };
    const { frame, press } = await answered(t, { shown: doc({ here: "applied" }) }, answers);
    await press("Apply here");
    await alerted(frame);
  });

  const end = { ...END, to: { place: "claude", file: "skills/plan/SKILL.md" } };
  const goes = (over: Partial<MirrorCard> = {}, ends: Partial<MirrorEnd> = {}) => ({
    ...pausing(),
    "mirror.list": {
      items: [{ ...kept, mirror: "all-skills", of: { doc: DOC }, paused: [], ends: [{ ...end, ...ends }], ...over }],
      next: null,
    },
  });

  it("takes a skill out with its files, and brings it back by the very pause each was left with", async (t) => {
    const shown = skillDoc({ here: "applied" });
    const out = await answered(t, { shown }, goes());
    await out.press("Take it out of this computer");
    assert.deepEqual(sent(out.mine, "mirror.drop"), [{ mirror: "all-skills", of: [{ doc: DOC }], remove: true }]);
    assert.deepEqual(called(out.mine, "mirror.pause"), []);
    const left: MirrorPaused = { by: "plugin", of: { doc: DOC }, place: "claude" };
    const back = await answered(t, { shown }, goes({ paused: [left] }));
    await back.press("Apply here");
    assert.deepEqual(sent(back.mine, "mirror.pause"), [
      { paused: false, mirror: "all-skills", place: "claude", of: { doc: DOC } },
    ]);
  });

  it("opens the first yes of what waits for it", async (t) => {
    const waits = goes({ review: "first", state: "waiting" }, { state: "waiting" });
    const { mine, press } = await answered(t, { shown: doc({ here: "waiting" }) }, waits);
    await press("Apply here");
    assert.deepEqual(sent(mine, "reviews.open"), [{ review: "first" }]);
    assert.deepEqual(called(mine, "mirror.pause"), []);
  });

  it("gives way to the one they choose of two that go to the same file", async (t) => {
    const shown = doc({
      here: "contested",
      rivals: [{ title: "Other", of: "everyone" }],
      of: "this",
    });
    const { mine, press } = await answered(t, ...setHere(shown));
    await press("Use «Style» from this computer");
    await press("Use «Other» for all your computers");
    assert.deepEqual(sent(mine, "mirror.pause"), [
      { paused: true, of: { doc: rivalId(0) } },
      { paused: false, of: { doc: DOC } },
      { paused: true, of: { doc: DOC } },
    ]);
  });

  it("has all of another skill give way, and not only what goes to the file that heads it", async (t) => {
    const faced = (id: string, rival: string, file: string) => ({
      ...kept,
      mirror: "all-skills",
      of: { doc: id },
      paused: [],
      ends: [{ ...end, to: { place: "claude", file }, state: "shared", rivals: [{ doc: rival }] }],
    });
    const named = (id: string, level: "claude" | "global", file: string) =>
      row(id, { kind: "skill", level, name: `tidy/${file}`, skill: "tidy", everyone: true });
    const rows = [named(DOC, "global", "SKILL.md"), named("more", "global", "more.md"), named("r1", "claude", "SKILL.md"), named("r2", "claude", "more.md"), named("r3", "claude", "own.md")];
    const shown = skillDoc({ here: "contested", rivals: [{ title: "Other", of: "everyone" }] });
    const { mine, press } = await answered(t, { shown }, {
      ...pausing(),
      "docs.list": listed(...rows),
      "mirror.list": { items: [faced(DOC, "r1", "skills/tidy/SKILL.md"), faced("more", "r2", "skills/tidy/more.md")] as unknown as MirrorCard[], next: null },
    });
    await press("Use «Tidy» for all your computers");
    const stilled = (sent(mine, "mirror.pause") as readonly { paused: boolean; of: { doc: string } }[]).filter((one) => one.paused);
    assert.deepEqual(stilled.map((one) => one.of.doc).sort(), ["r1", "r2", "r3"]);
  });
});
