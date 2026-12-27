import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { AgentDoc } from "tisty-api";
import { refuses } from "../../sdk/simulated.mjs";
import {
  asked,
  button,
  card,
  count,
  DOC,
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

const DENIED = "What Tisty says of denied, in the language of the person.";

const texts = (frame: Frame, selector: string) => frame.locator(selector).allTextContents();
const pills = (frame: Frame) => texts(frame, ".pills > span");
const does = (frame: Frame) => texts(frame, "header .does button");
const noted = (frame: Frame) => texts(frame, "header h2 ~ p");
const hereSaid = (frame: Frame) => texts(frame, ".here p");
const hereDoes = (frame: Frame) => texts(frame, ".here button");

const other = { title: "Other", of: { kind: "everyone" as const } };
const third = { title: "Third", of: { kind: "other" as const, name: "Pear" } };
const mine = { title: "Style", of: { kind: "mine" as const } };
const APPLY = ["Apply here", "Not on this computer"];
const CHOOSE = ["Use «Style» from this computer", "Use «Other» for all your computers"];
const OTHER = "«Other» for all your computers";

describe("the head of the card", () => {
  const skill = skillDoc({ label: "Tidy", here: "applied" });
  const memory = doc({
    kind: "memory",
    level: "claude",
    levelName: "Claude Code",
    name: "demo.md",
    label: "demo.md",
  });
  const elsewhere = doc({ here: "other-computer" });
  const proposed = doc({
    proposal: {
      via: null,
      at: "2026-06-10T09:00:00Z",
      print: "q1",
      against: null,
      retimed: null,
      stale: false,
      unfit: null,
    },
  });
  const EDIT = ["Edit", "History", "Copy link"];
  const READ = ["History", "Copy link"];

  for (const [what, shown, said, title, open, shut] of [
    ["a rule", doc(), ["Rule", "All your agents", "In sync"], "Style", EDIT, READ],
    ["a skill", skill, ["Skill", "About to be written"], "Tidy", EDIT, READ],
    ["a hook", hookDoc({ label: "Guard" }), ["Hook", "This computer"], "Guard", EDIT, READ],
    ["a memory", memory, ["Agent memory", "Claude Code", "In sync"], "demo.md", READ, READ],
    [
      "a document of another computer",
      elsewhere,
      ["Rule", "All your agents", "In sync"],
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
    const named = (of: AgentDoc["called"]["of"]) => hookDoc({ called: { title: "guard", of } });
    const { frame, world, open } = await card(t, { shown: named({ kind: "mine" }) });
    assert.deepEqual(await pills(frame), ["Hook", "This computer"]);
    world.shown = named({ kind: "everyone" });
    assert.deepEqual(await pills(await open()), ["Hook", "All your computers"]);
    world.shown = named({ kind: "other", name: "Pear" });
    assert.deepEqual(await pills(await open()), ["Hook", "For another computer"]);
  });

  it("offers no hook of another computer to be registered", async (t) => {
    const shown = hookDoc({
      here: "other-computer",
      called: { title: "guard", of: { kind: "other", name: "Pear" } },
    });
    const { frame } = await card(t, { shown, hooked: hookLook({ state: "elsewhere" }) });
    assert.equal(await offered(frame, "Register"), false);
  });

  it("names who does not get a rule for all", async (t) => {
    const { frame } = await card(t, { shown: doc({ missed: ["Codex", "Gemini"] }) });
    assert.equal((await pills(frame))[1], "All your agents but Codex, Gemini");
  });

  it("says a proposal waits, and Tisty's own memory file is a memory", async (t) => {
    const { frame, world, open } = await card(t, { shown: proposed });
    assert.equal((await pills(frame)).at(-1), "Proposal");
    world.shown = doc({ name: "tisty-memory.md" });
    assert.equal((await pills(await open()))[0], "Agent memory");
  });

  it("says what the file is for, and of a memory who writes it", async (t) => {
    const shown = doc({ own: { about: "How we write", fields: [], raw: null } });
    const { frame, world, open } = await card(t, { shown });
    assert.deepEqual(await noted(frame), ["How we write"]);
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

describe("what keeps this computer from writing a document", () => {
  const cases: readonly (readonly [string, Partial<AgentDoc>, string, readonly string[]])[] = [
    ["waits here", { here: "waiting" }, "This document comes from another computer.", APPLY],
    [
      "was approved and waits",
      { here: "approved-waiting" },
      "You approved its words on this computer",
      APPLY,
    ],
    [
      "waits against another",
      { here: "waiting", rivals: [other], called: mine },
      `On this computer ${OTHER} already goes to the same file. Which one rules here?`,
      CHOOSE,
    ],
    [
      "waits against two",
      { here: "waiting", rivals: [other, third], called: mine },
      `On this computer ${OTHER}, «Third» from Pear already goes`,
      ["Use «Style» from this computer", "Not on this computer"],
    ],
    [
      "is contested with a rival",
      { here: "contested", rivals: [other], called: mine },
      "Which one rules here?",
      CHOOSE,
    ],
    [
      "is contested by none",
      { here: "contested" },
      "Does this one write it?",
      ["Apply here"],
    ],
    ["was declined", { here: "declined" }, "You chose not to apply it", ["Apply here"]],
    [
      "was declined beside a rival",
      { here: "declined", rivals: [other], called: mine },
      "You chose not to apply it",
      ["Apply here"],
    ],
    [
      "stands aside",
      { here: "aside" },
      "another document writes this file.",
      ["Apply here"],
    ],
    [
      "stands aside for a rival",
      { here: "aside", rivals: [other], called: mine },
      `On this computer ${OTHER} rules.`,
      ["Use «Style» from this computer"],
    ],
    ["was put there by an agent", { here: "placed-by-agent" }, "An agent put it here", []],
    ["is another computer's memory", { here: "other-memory" }, "Another computer's agent", []],
    ["is another computer's", { here: "other-computer" }, "It belongs to another", []],
    ["names an unknown agent", { here: "newer" }, "this Tisty does not know", []],
    ["says two computers", { here: "apart" }, "its text says another's", ["Go by its folder"]],
  ];

  for (const [how, over, said, buttons] of cases)
    it(`is told on a rule that ${how}`, async (t) => {
      const { frame } = await card(t, { shown: doc({ ...over, places: [] }) });
      assert.equal(await count(frame, ".here[role=status]"), 1);
      const [first] = await hereSaid(frame);
      assert.ok(first?.includes(said), first);
      assert.deepEqual(await hereDoes(frame), buttons);
    });

  for (const here of ["applied", "away", "not-agreed", "hook-waiting"] as const)
    it(`is not told of one ${here}`, async (t) => {
      const { frame } = await card(t, { shown: doc({ here }) }, { without: ["agents.resolve"] });
      assert.equal(await count(frame, ".here"), 0);
    });

  it("applies it here or leaves it out, as they press", async (t) => {
    const { mine: page, press } = await card(t, { shown: doc({ here: "waiting", places: [] }) });
    await press("Apply here");
    await press("Not on this computer");
    assert.deepEqual(asked(page), [
      { method: "agents.setHere", args: { id: DOC, here: true } },
      { method: "agents.setHere", args: { id: DOC, here: false } },
    ]);
  });

  it("chooses between this one and its rival", async (t) => {
    const shown = doc({ here: "contested", rivals: [other], called: mine, places: [] });
    const { mine: page, press } = await card(t, { shown });
    for (const name of CHOOSE) await press(name);
    assert.deepEqual(
      asked(page).map((one) => one.args),
      [
        { id: DOC, here: true },
        { id: DOC, here: false },
      ],
    );
  });

  for (const name of APPLY)
    it(`says why when «${name}» is denied`, async (t) => {
      const answers = { "agents.setHere": refuses("denied") };
      const shown = doc({ here: "waiting", places: [] });
      const { frame, press } = await card(t, { shown }, { answers });
      await press(name);
      await says(frame, DENIED);
      assert.deepEqual(await hereDoes(frame), APPLY);
    });

  it("offers nothing to apply without agents.write", async (t) => {
    const shown = doc({ here: "waiting", places: [] });
    const { frame } = await card(t, { shown }, { without: ["agents.write"] });
    assert.deepEqual(await hereDoes(frame), []);
    assert.equal((await hereSaid(frame)).length, 1);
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
    const shown = doc({ folderOff: true, places: [place({ state: { kind: "off" } })] });
    const { frame } = await card(t, { shown });
    await says(frame, "Not synced with your agents · ");
    assert.equal(await offered(frame, "Sync"), true);
  });

  it("offers no way to start without agents.write", async (t) => {
    const shown = doc({ folderOff: true, places: [place({ state: { kind: "off" } })] });
    const { frame } = await card(t, { shown }, { without: ["agents.write"] });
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
    ["a skill without agents.write", skillDoc(), { without: ["agents.write"] }],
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

  const TURNS = "Pause Claude Code";
  for (const [how, shown, said] of [
    ["one file", doc(), `Yes${TURNS}`],
    [
      "two files",
      doc({ places: [place(), place({ agent: "codex", name: "Codex", path: "b" })] }),
      `Yes${TURNS}Pause Codex`,
    ],
    [
      "one paused",
      doc({
        places: [
          place(),
          place({ agent: "codex", name: "Codex", path: "b", state: { kind: "off" } }),
        ],
      }),
      `Yes, except Codex (paused)${TURNS}Resume Codex`,
    ],
    ["a file not allowed", doc({ places: [place({ state: { kind: "no-consent" } })] }), "Not allowed"],
    ["the folder off", doc({ folderOff: true }), "No, Agents does not sync"],
  ] as const)
    it(`turns sync from its row, with ${how}`, async (t) => {
      const { frame } = await card(t, { shown });
      assert.equal(await factOf(frame, "Syncs on this computer"), said);
    });

  it("turns no sync from the row of a skill, a hook or without agents.write", async (t) => {
    const { frame, world, open } = await card(t, { shown: skillDoc() });
    assert.equal(await factOf(frame, "Syncs on this computer"), "Yes");
    world.shown = hookDoc();
    assert.equal(await factOf(await open(), "Syncs on this computer"), null);
    const shut = await card(t, {}, { without: ["agents.write"] });
    assert.equal(await factOf(shut.frame, "Syncs on this computer"), "Yes");
  });
});
