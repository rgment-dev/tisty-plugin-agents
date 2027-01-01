import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import { button, called, clashOf, DOC, doc, factOf, offered, place, quiet, sent, skillBody, skillDoc } from "../agents.ts";
import { alerted, answered, no } from "../answered.ts";

const two = () =>
  doc({
    places: [
      place(),
      place({ agent: "codex", name: "Codex", path: "b", state: { kind: "off" } }),
    ],
  });
const theirs = (kept: boolean) =>
  skillDoc({
    places: [
      place({
        state: { kind: "held" },
        theirs: { unit: "{home}/.claude/skills/tidy", kept },
        path: "{home}/.claude/skills/tidy/SKILL.md",
      }),
    ],
  });

const does = (frame: Frame) => frame.locator("header .does button").allTextContents();
const KEEP = "Keep Claude Code's";
const WRITE = "Write Tisty's, with a backup";
const SKILL_PATH = "{home}/.claude/skills/tidy/SKILL.md";

describe("the head of the card, pressed", () => {
  it("asks to write in the document, and to stop, as Tisty says it is", async (t) => {
    const { mine, frame, press, tell } = await answered(t);
    await press("Edit");
    await tell({ editing: true });
    assert.deepEqual(await does(frame), ["Done", "History", "Copy link"]);
    await press("Done");
    await tell({ editing: false });
    assert.deepEqual(await does(frame), ["Edit", "History", "Copy link"]);
    assert.deepEqual(sent(mine, "card.setEditing"), [{ on: true }, { on: false }]);
  });

  it("opens its history and copies its link", async (t) => {
    const { mine, press } = await answered(t);
    await press("History");
    await press("Copy link");
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "history", id: DOC }]);
    assert.deepEqual(sent(mine, "ui.copy"), [{ doc: DOC }]);
  });

  it("leads to where the person says who may read the skills of all", async (t) => {
    const { mine, frame, press } = await answered(t, { shown: skillDoc({ unasked: ["OpenCode"] }) });
    assert.equal(await factOf(frame, "Waiting for your yes"), "OpenCodeGo to Settings");
    await press("Go to Settings");
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "settings", section: "agents" }]);
  });

  it("says why when Settings cannot be opened", async (t) => {
    const shown = skillDoc({ unasked: ["OpenCode"] });
    const { mine, frame, press } = await answered(t, { shown }, { "ui.open": no });
    await press("Go to Settings");
    assert.equal(called(mine, "ui.open")[0]?.refused, "denied");
    await alerted(frame);
  });

  for (const [method, name] of [
    ["card.setEditing", "Edit"],
    ["ui.open", "History"],
    ["ui.copy", "Copy link"],
  ] as const)
    it(`says why when ${method} is denied`, async (t) => {
      const { mine, frame, press } = await answered(t, {}, { [method]: no });
      await press(name);
      assert.equal(called(mine, method)[0]?.refused, "denied");
      await alerted(frame);
    });
});

const turns: readonly (readonly [string, string, () => ReturnType<typeof doc>, string, object])[] = [
  ["pauses the only one", "agents.setSync", () => doc(), "Pause Claude Code", { on: false, agent: "claude" }],
  ["pauses one of two", "agents.setSync", two, "Pause Claude Code", { on: false, agent: "claude" }],
  ["resumes one of two", "agents.setSync", two, "Resume Codex", { on: true, agent: "codex" }],
  [
    "starts to sync a folder that does not",
    "agents.setSync",
    () => doc({ folderOff: true, places: [place({ state: { kind: "off" } })] }),
    "Sync",
    { on: true },
  ],
  [
    "goes by its folder",
    "agents.resolveChange",
    () => doc({ here: "apart", print: "p-doc", places: [] }),
    "Go by its folder",
    { id: DOC, kind: "apart", print: "p-doc", leaning: "approve" },
  ],
  [
    "keeps the assistant's own skill",
    "mirror.pause",
    () => theirs(false),
    KEEP,
    { paused: true, place: "claude", of: { doc: DOC } },
  ],
  [
    "writes Tisty's over the assistant's",
    "reviews.open",
    () => theirs(false),
    WRITE,
    { review: clashOf(SKILL_PATH), suggest: "leave" },
  ],
  [
    "writes Tisty's once theirs was kept",
    "mirror.pause",
    () => theirs(true),
    WRITE,
    { paused: false, place: "claude", of: { doc: DOC } },
  ],
];

describe("what the card asks of Tisty", () => {
  for (const [what, method, shown, name, args] of turns) {
    it(`${what}`, async (t) => {
      const { mine, press } = await answered(t, { shown: shown(), body: skillBody() });
      await press(name);
      assert.deepEqual(sent(mine, method), [args]);
    });

    it(`says why when it is denied that it ${what}`, async (t) => {
      const over = { shown: shown(), body: skillBody() };
      const { mine, frame, press } = await answered(t, over, { [method]: no });
      await press(name);
      assert.equal(called(mine, method)[0]?.refused, "denied");
      await alerted(frame);
      assert.equal(await button(frame, name).isEnabled(), true);
    });
  }
});

describe("a skill the assistant already had", () => {
  it("asks which stays, naming the folder", async (t) => {
    const { frame } = await answered(t, { shown: theirs(false), body: skillBody() });
    const said = await frame.locator(".warning").allTextContents();
    assert.ok(said.some((one) => one.startsWith("Claude Code already has a skill of its own")), said.join());
    assert.equal(await offered(frame, KEEP), true);
    assert.equal(await offered(frame, WRITE), true);
  });

  it("offers only Tisty's once theirs was kept", async (t) => {
    const { frame } = await answered(t, { shown: theirs(true), body: skillBody() });
    assert.equal(await offered(frame, KEEP), false);
    assert.equal(await offered(frame, WRITE), true);
  });

  for (const [how, more] of [
    ["locked", { locked: true }],
    ["without mirror.out or mirror.in", { without: ["mirror.out", "mirror.in"] }],
  ] as const)
    it(`offers neither ${how}`, async (t) => {
      const { mine, frame } = await answered(t, { shown: theirs(false), body: skillBody() }, {}, more);
      await quiet(mine);
      assert.equal(await offered(frame, KEEP), false);
      assert.equal(await offered(frame, WRITE), false);
    });
});
