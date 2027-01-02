import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import {
  becomes,
  button,
  called,
  count,
  DOC,
  hookDoc,
  hookLook,
  like,
  offered,
  quiet,
  says,
  sent,
  skillBody,
  skillDoc,
  state,
} from "../agents.ts";
import { alerted, answered, HOOK_AGENTS, no } from "../answered.ts";

const KEEP = "Save header";
const SAVE = "Save";
const name = (frame: Frame) => frame.locator(".ask input[type=text]");
const about = (frame: Frame) => frame.locator(".ask textarea");
const forms = (frame: Frame) => count(frame, ".ask");
const change = (frame: Frame) => button(frame, "Change").first();
const header = () => ({ shown: skillDoc(), body: skillBody() });
const set = (over: object) => ({
  items: [{ id: DOC, print: "p1", header: "words", fields: { name: "tidy", description: "Tidies up", ...over } }],
});

describe("the form of a skill's header", () => {
  const open = async (t: Parameters<typeof answered>[0], answers = {}) => {
    const card = await answered(t, header(), answers);
    await change(card.frame).click();
    return { ...card, save: button(card.frame, KEEP) };
  };

  it("opens with what the header says, and cannot be saved unchanged or empty", async (t) => {
    const { frame, save } = await open(t);
    assert.equal(await name(frame).inputValue(), "tidy");
    assert.equal(await about(frame).inputValue(), "Tidies up");
    assert.equal(await save.isDisabled(), true);
    await about(frame).fill("Tidies up  ");
    assert.equal(await save.isDisabled(), true);
    await about(frame).fill("");
    assert.equal(await save.isDisabled(), true);
    await about(frame).fill("Sweeps");
    assert.equal(await save.isDisabled(), false);
    for (const unfit of ["", "two words", "-tidy"]) {
      await name(frame).fill(unfit);
      assert.equal(await save.isDisabled(), true, unfit);
    }
  });

  it("writes the name in lowercase, and warns when it is not the folder's", async (t) => {
    const { frame } = await open(t);
    const warned = "Your agents find this skill by its folder, tidy: keep the same name.";
    assert.equal(await frame.locator(".ask p.amber").count(), 0);
    await name(frame).fill("SWEEP");
    assert.equal(await name(frame).inputValue(), "sweep");
    await says(frame, warned);
  });

  it("saves on Enter in its name what it says, and closes once done", async (t) => {
    const { mine, frame, world } = await open(t);
    await name(frame).press("Enter");
    await quiet(mine);
    assert.deepEqual(sent(mine, "docs.setFields"), []);
    world.answer = "declined";
    await name(frame).fill("sweep");
    await name(frame).press("Enter");
    await quiet(mine);
    assert.deepEqual(sent(mine, "docs.setFields"), [set({ name: "sweep" })]);
    assert.equal(await forms(frame), 1);
    assert.equal(await name(frame).inputValue(), "sweep");
    world.answer = "done";
    await button(frame, KEEP).click();
    await becomes(() => forms(frame), 0);
  });

  it("starts again from the header when it changed meanwhile, and so undoes nothing", async (t) => {
    const { mine, frame, world, tell } = await open(t);
    await name(frame).fill("sweep");
    await tell();
    await quiet(mine);
    assert.equal(await name(frame).inputValue(), "sweep");
    world.body = skillBody("tidy", "Tidies up and sweeps");
    await tell();
    await quiet(mine);
    assert.equal(await about(frame).inputValue(), "Tidies up and sweeps");
    assert.equal(await name(frame).inputValue(), "tidy");
  });

  it("closes on Escape and on Cancel, asking nothing", async (t) => {
    const { mine, frame, press } = await open(t);
    await name(frame).press("Escape");
    assert.equal(await forms(frame), 0);
    await change(frame).click();
    await press("Cancel");
    assert.equal(await forms(frame), 0);
    assert.deepEqual(sent(mine, "docs.setFields"), []);
  });

  it("says why it was not saved, and stays open", async (t) => {
    const { mine, frame, press } = await open(t, { "docs.setFields": no });
    await about(frame).fill("Sweeps");
    await press(KEEP);
    assert.equal(called(mine, "docs.setFields")[0]?.refused, "denied");
    await alerted(frame);
    assert.equal(await forms(frame), 1);
    assert.equal(await about(frame).inputValue(), "Sweeps");
  });
});

const front = "---\nagent: global/skill/tidy/SKILL.md\n---\n";

describe("the repair of a header no assistant can read", () => {
  const broken = [
    ["is missing", `${front}words\n`, "This skill's header lacks name, description."],
    ["is unclosed", `${front}---\nname: tidy\nwords\n`, "has no closing --- line"],
    ["cannot be read", `${front}---\nname: tidy\nTidies up\n---\n`, "header can't be read"],
    ["lacks what it is for", `${front}---\nname: tidy\n---\n`, "header lacks description."],
  ] as const;

  for (const [how, body, said] of broken)
    it(`is offered when the header ${how}`, async (t) => {
      const { frame } = await answered(t, { shown: skillDoc(), body });
      await says(frame, said);
      assert.equal(await offered(frame, "Repair header"), true);
      assert.equal(await forms(frame), 0);
    });

  const body = `${front}words\n`;

  it("starts from the folder's name, and saves once it says what it is for", async (t) => {
    const { mine, frame, press } = await answered(t, { shown: skillDoc(), body });
    await press("Repair header");
    assert.equal(await name(frame).inputValue(), "tidy");
    assert.equal(await button(frame, KEEP).isDisabled(), true);
    await about(frame).fill("Tidies up");
    await press(KEEP);
    assert.deepEqual(sent(mine, "docs.setFields"), [set({})]);
    await becomes(() => forms(frame), 0);
  });

  it("saves what could be told of it, with nothing to change", async (t) => {
    const twice = `${front}---\nname: tidy\nname: tidy\ndescription: Tidies up\n---\n`;
    const { mine, press } = await answered(t, { shown: skillDoc(), body: twice });
    await press("Repair header");
    await press(KEEP);
    assert.deepEqual(sent(mine, "docs.setFields"), [set({})]);
  });

  it("stays open when declined, and says why when denied", async (t) => {
    const { mine, frame, press } = await answered(t, { shown: skillDoc(), body }, { "docs.setFields": no });
    await press("Repair header");
    await about(frame).fill("Tidies up");
    await press(KEEP);
    assert.equal(called(mine, "docs.setFields")[0]?.refused, "denied");
    await alerted(frame);
    assert.equal(await forms(frame), 1);
  });

  for (const [how, shown, more] of [
    ["on a locked document", skillDoc(), { locked: true }],
    ["without docs.organize", skillDoc(), { without: ["docs.organize"] }],
    ["on another computer's skill", skillDoc({ here: "other-computer" }), {}],
  ] as const)
    it(`is told and not offered ${how}`, async (t) => {
      const { frame } = await answered(t, { shown, body }, {}, more);
      await says(frame, "header lacks name");
      assert.equal(await offered(frame, "Repair header"), false);
    });
});

const known = { "agents.check": { ...state(), hookAgents: HOOK_AGENTS } };
const hooked = () => ({ shown: hookDoc(), hooked: hookLook() });
const kept = (over: object = {}) => ({
  items: [
    {
      id: DOC,
      print: "p1",
      fields: {
        "hook-event": "before-tool",
        "hook-tools": "shell",
        "hook-timeout": 10,
        "hook-agents": ["claude-code", "codex"],
        ...over,
      },
    },
  ],
});

describe("the form of when a hook runs", () => {
  const open = async (t: Parameters<typeof answered>[0], answers = {}) => {
    const card = await answered(t, hooked(), { ...known, ...answers });
    await change(card.frame).click();
    const { frame } = card;
    return {
      ...card,
      save: button(frame, SAVE),
      seconds: frame.locator(".ask input[type=number]"),
      lists: frame.locator(".ask select"),
      box: (label: string) => frame.locator(".ask fieldset label", { hasText: label }).locator("input"),
    };
  };

  it("opens with how it runs, and every assistant to choose from", async (t) => {
    const { frame, save, seconds, lists, box } = await open(t);
    assert.equal(await lists.nth(0).inputValue(), "before-tool");
    assert.equal(await lists.nth(1).inputValue(), "shell");
    assert.equal(await seconds.inputValue(), "10");
    assert.deepEqual(await frame.locator(".ask fieldset label").allTextContents(), [
      "Claude Code",
      "Cursor",
      "Codex",
    ]);
    assert.equal(await box("Cursor").isChecked(), false);
    assert.equal(await save.isDisabled(), true);
  });

  it("starts again from how it runs when that changed meanwhile", async (t) => {
    const { mine, world, tell, seconds } = await open(t);
    await seconds.fill("30");
    world.hooked = { ...world.hooked, state: "changed" };
    await tell();
    await quiet(mine);
    assert.equal(await seconds.inputValue(), "30");
    world.hooked = { ...world.hooked, timeoutSeconds: 20 };
    await tell();
    await quiet(mine);
    assert.equal(await seconds.inputValue(), "20");
  });

  it("cannot be saved with no assistant or with seconds out of bounds", async (t) => {
    const { save, seconds, box } = await open(t);
    for (const unfit of ["", "0", "601", "1.5"]) {
      await seconds.fill(unfit);
      assert.equal(await save.isDisabled(), true, unfit);
    }
    await seconds.fill("600");
    assert.equal(await save.isDisabled(), false);
    await box("Claude Code").uncheck();
    await box("Codex").click();
    assert.equal(await save.isDisabled(), true);
    await box("Cursor").check();
    assert.equal(await save.isDisabled(), false);
  });

  it("drops an assistant Tisty no longer finds once it is taken off", async (t) => {
    const { box } = await open(t);
    await box("Codex").click();
    await becomes(() => box("Codex").count(), 0);
  });

  it("sends when it runs, and nothing else of the hook", async (t) => {
    const { mine, save, seconds } = await open(t);
    await seconds.fill("30");
    await save.click();
    await quiet(mine);
    assert.deepStrictEqual(sent(mine, "docs.setFields"), [kept({ "hook-timeout": 30 })]);
  });

  it("asks for no tools at a moment around none, and sends any", async (t) => {
    const { mine, frame, save, seconds, lists } = await open(t);
    await lists.nth(0).selectOption("stop");
    assert.equal(await lists.count(), 1);
    await save.click();
    await quiet(mine);
    like(sent(mine, "docs.setFields"), [kept({ "hook-event": "stop", "hook-tools": "any" })]);
    await becomes(() => forms(frame), 0);
    assert.equal(await seconds.count(), 0);
  });

  it("saves on Enter, stays open when declined and closes once done", async (t) => {
    const { mine, frame, world, seconds } = await open(t);
    world.answer = "declined";
    await seconds.fill("30");
    await seconds.press("Enter");
    await quiet(mine);
    like(sent(mine, "docs.setFields"), [kept({ "hook-timeout": 30 })]);
    assert.equal(await forms(frame), 1);
    assert.equal(await seconds.inputValue(), "30");
    world.answer = "done";
    await seconds.press("Enter");
    await becomes(() => forms(frame), 0);
  });

  it("warns of little time on every tool call", async (t) => {
    const { frame, seconds, lists } = await open(t);
    await lists.nth(1).selectOption("any");
    await seconds.fill("2");
    await says(frame, "It runs around every tool call with under 5 s");
  });

  it("closes on Escape, asking nothing", async (t) => {
    const { mine, frame, seconds } = await open(t);
    await seconds.press("Escape");
    assert.equal(await forms(frame), 0);
    assert.deepEqual(sent(mine, "docs.setFields"), []);
  });

  it("says why it was not saved, and stays open", async (t) => {
    const { mine, frame, save, seconds } = await open(t, { "docs.setFields": no });
    await seconds.fill("30");
    await save.click();
    await quiet(mine);
    assert.equal(called(mine, "docs.setFields")[0]?.refused, "denied");
    await alerted(frame);
    assert.equal(await forms(frame), 1);
  });

  it("has only the assistants it names when Tisty cannot tell which there are", async (t) => {
    const { mine, frame } = await open(t, { "agents.check": no });
    assert.equal(called(mine, "agents.check")[0]?.refused, "denied");
    assert.deepEqual(await frame.locator(".ask fieldset label").allTextContents(), [
      "Claude Code",
      "Codex",
    ]);
  });

  for (const [how, more] of [
    ["on a locked document", { locked: true }],
    ["without docs.organize", { without: ["docs.organize"] }],
  ] as const)
    it(`is not offered ${how}`, async (t) => {
      const { frame } = await answered(t, hooked(), known, more);
      assert.equal(await offered(frame, "Change"), false);
    });
});
