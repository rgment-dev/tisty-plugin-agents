import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import {
  button,
  card,
  doc,
  factOf,
  hookDoc,
  hookLook,
  offered,
  outside,
  place,
  says,
  skillBody,
  skillDoc,
  text,
} from "../agents.ts";
import { review } from "../answered.ts";

const texts = (frame: Frame, selector: string) => frame.locator(selector).allTextContents();
const pills = (frame: Frame) => texts(frame, ".pills > span");
const does = (frame: Frame) => texts(frame, "header .does button");
const noted = (frame: Frame) => texts(frame, "header h2 ~ p");

describe("the head of the card", () => {
  const skill = skillDoc();
  const memory = doc({
    kind: "memory",
    level: "claude",
    name: "demo.md",
    title: "demo.md",
  });
  const elsewhere = doc({ here: "other-computer" });
  const EDIT = ["Edit", "History", "Copy link"];
  const READ = ["History", "Copy link"];

  for (const [what, shown, said, title, open, shut] of [
    ["a rule", doc(), ["Rule", "All your agents", "In sync"], "Style", EDIT, READ],
    ["a skill", skill, ["Skill", "About to be written"], "Tidy", EDIT, READ],
    ["a hook", hookDoc(), ["Hook", "This computer"], "Guard", EDIT, READ],
    ["a memory", memory, ["Agent memory", "Claude", "In sync"], "demo.md", READ, READ],
    [
      "a document of another computer",
      elsewhere,
      ["Rule", "All your agents"],
      "Style",
      READ,
      READ,
    ],
  ] as const)
    for (const locked of [false, true])
      it(`names ${what}${locked ? ", locked" : ""}, how it stands and what can be done`, async (t) => {
        const { frame } = await card(t, { shown }, { locked });
        assert.deepEqual(await pills(frame), said);
        assert.deepEqual(await texts(frame, "header h2"), [title]);
        assert.deepEqual(await does(frame), locked ? shut : open);
      });

  it("says on which computers a hook is", async (t) => {
    const { frame, world, open } = await card(t, { shown: hookDoc() });
    assert.deepEqual(await pills(frame), ["Hook", "This computer"]);
    world.shown = hookDoc({ of: "everyone" });
    assert.deepEqual(await pills(await open()), ["Hook", "All your computers"]);
    world.shown = hookDoc({ here: "other-computer" });
    assert.deepEqual(await pills(await open()), ["Hook", "For another computer"]);
  });

  it("offers no hook of another computer to be registered", async (t) => {
    const shown = hookDoc({ here: "other-computer" });
    const { frame } = await card(t, { shown, hooked: hookLook({ state: "elsewhere" }) });
    assert.equal(await offered(frame, "Register"), false);
  });

  it("names who does not get a rule for all", async (t) => {
    const { frame } = await card(t, { shown: doc({ given: ["codex", "dsh", "cursor"] }) });
    assert.equal((await pills(frame))[1], "All your agents but Codex, DeepSeek Harness, Cursor");
  });

  it("says a proposal waits, and Tisty's own memory file is a memory", async (t) => {
    const { frame, world, open } = await card(t, { proposals: [review()] });
    assert.equal((await pills(frame)).at(-1), "Proposal");
    world.shown = doc({ name: "tisty-memory.md" });
    assert.equal((await pills(await open()))[0], "Agent memory");
  });

  it("says what the file is for, and of a memory who writes it", async (t) => {
    const body = "---\nagent: global/rule/style.md\n---\n---\ndescription: How we write\n---\nUse tabs\n";
    const { frame, world, open } = await card(t, { body });
    assert.deepEqual(await noted(frame), ["How we write"]);
    world.body = "Words\n";
    world.shown = memory;
    const [note] = await noted(await open());
    assert.match(note ?? "", /^The agent writes this file itself.*Your rules for this agent go/);
    world.shown = doc({ kind: "memory", here: "other-memory" });
    const [away] = await noted(await open());
    assert.match(away ?? "", /^The agent writes this file itself/);
    assert.doesNotMatch(away ?? "", /Your rules for this agent/);
  });

  it("leaves out history and the link without ui.open and ui.copy", async (t) => {
    const { frame } = await card(t, {}, { without: ["ui.open", "ui.copy"] });
    assert.deepEqual(await does(frame), ["Edit"]);
  });
});


describe("what else the card says", () => {
  const NOWHERE = "No agent on this computer reads this document yet.";
  const UNFIT = "A rule for all your agents is written only with a name of lowercase letters";

  it("says of a document with no file that no agent reads it", async (t) => {
    const { frame, world, open } = await card(t, { shown: doc({ places: [] }) });
    await says(frame, NOWHERE);
    world.shown = doc({ here: "applied", places: [] });
    await says(await open(), NOWHERE);
    world.shown = doc({ here: "waiting", places: [] });
    assert.ok(!(await text(await open())).includes(NOWHERE));
  });

  it("says when the folder does not sync, with a way to start where allowed", async (t) => {
    const shown = doc({ isOff: true, places: [place({ state: "paused" })] });
    const { frame } = await card(t, { shown });
    await says(frame, "Not synced with your agents · ");
    assert.equal(await offered(frame, "Sync"), true);
  });

  it("offers no way to start without mirror.out", async (t) => {
    const shown = doc({ isOff: true, places: [place({ state: "paused" })] });
    const { frame } = await card(t, { shown }, { without: ["mirror.out"] });
    await says(frame, "Not synced with your agents");
    assert.equal(await offered(frame, "Sync"), false);
  });

  it("warns of a rule for all whose name no agent is written with", async (t) => {
    const shown = doc({ name: "Bad Name.md" });
    const { frame, world, open } = await card(t, { shown });
    await says(frame, UNFIT);
    world.shown = doc({ name: "Bad Name.md", level: "claude" });
    assert.ok(!(await text(await open())).includes(UNFIT));
  });

  it("neither approves nor discards a file changed outside on a locked document", async (t) => {
    const { frame } = await card(t, { shown: doc({ places: [outside()] }) }, { locked: true });
    await says(frame, "This document is locked or in the archive.");
    assert.equal(await button(frame, "Approve the change").count(), 0);
    assert.equal(await button(frame, "Discard").count(), 0);
  });

  it("shows the header of a skill, with a way to change it where allowed", async (t) => {
    const over = { shown: skillDoc(), body: skillBody() };
    const { frame, tell } = await card(t, over);
    assert.equal(await factOf(frame, "Header"), "tidyChange");
    await tell({ locked: true });
    assert.equal(await factOf(frame, "Header"), "tidy");
  });

  for (const [how, shown, how2] of [
    ["another computer's skill", skillDoc({ here: "other-computer" }), {}],
    ["a skill without docs.organize", skillDoc(), { without: ["docs.organize"] }],
  ] as const)
    it(`offers no change of the header of ${how}`, async (t) => {
      const { frame } = await card(t, { shown, body: skillBody() }, how2);
      assert.equal(await factOf(frame, "Header"), "tidy");
    });

  it("has no header row for a rule", async (t) => {
    const { frame } = await card(t);
    assert.equal(await factOf(frame, "Header"), null);
  });

  it("says when a hook runs, with a way to change it where allowed", async (t) => {
    const RUNS = "Before a tool · Terminal · 10 s at most · Claude Code, Codex";
    const over = { shown: hookDoc(), hooked: hookLook() };
    const { frame, tell } = await card(t, over);
    assert.equal(await factOf(frame, "Runs"), `${RUNS}Change`);
    await tell({ locked: true });
    assert.equal(await factOf(frame, "Runs"), RUNS);
  });

  const TURNS = "Pause Claude";
  for (const [how, shown, said] of [
    ["one file", doc(), `Yes${TURNS}`],
    [
      "two files",
      doc({ places: [place(), place({ path: "{home}/.copilot/instructions/style.instructions.md" })] }),
      `Yes${TURNS}Pause Copilot`,
    ],
    [
      "one paused",
      doc({
        places: [
          place(),
          place({ path: "{home}/.copilot/instructions/style.instructions.md", state: "paused" }),
        ],
      }),
      `Yes, except Copilot (paused)${TURNS}Resume Copilot`,
    ],
    ["a file not allowed", doc({ places: [place({ state: "unplaced" })] }), "Not allowed"],
    ["the folder off", doc({ isOff: true }), "No, Agents does not sync"],
  ] as const)
    it(`turns sync from its row, with ${how}`, async (t) => {
      const { frame } = await card(t, { shown });
      assert.equal(await factOf(frame, "Syncs on this computer"), said);
    });

  it("turns no sync from the row of a skill, a hook or without mirror.out", async (t) => {
    const { frame, world, open } = await card(t, { shown: skillDoc() });
    assert.equal(await factOf(frame, "Syncs on this computer"), "Yes");
    world.shown = hookDoc();
    assert.equal(await factOf(await open(), "Syncs on this computer"), null);
    const shut = await card(t, {}, { without: ["mirror.out"] });
    assert.equal(await factOf(shut.frame, "Syncs on this computer"), "Yes");
  });
});
