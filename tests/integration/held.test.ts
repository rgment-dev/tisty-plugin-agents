import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { AgentDoc, FolderCard } from "tisty-api";
import { refuses } from "../../sdk/simulated.mjs";
import {
  asked,
  card,
  count,
  DOC,
  doc,
  folder,
  says,
  sent,
  type World,
} from "../agents.ts";

const DENIED = "What Tisty says of denied, in the language of the person.";
const texts = (frame: Frame, selector: string) => frame.locator(selector).allTextContents();
const hereSaid = (frame: Frame) => texts(frame, ".here p");
const hereDoes = (frame: Frame) => texts(frame, ".here button");
const other = { title: "Other", of: { kind: "everyone" as const } };
const third = { title: "Third", of: { kind: "other" as const, name: "Pear" } };
const mine = { title: "Style", of: { kind: "mine" as const } };
const APPLY = ["Apply here", "Not on this computer"];
const CHOOSE = ["Use «Style» from this computer", "Use «Other» for all your computers"];
const OTHER = "«Other» for all your computers";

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
    ["says two computers", { here: "apart" }, "its text says another's", []],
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
      const { frame } = await card(t, { shown: doc({ here }) });
      assert.equal(await count(frame, ".here"), 0);
    });

  const inFolder = (computer: FolderCard["computer"]): Partial<World> => ({
    shown: doc({ here: "apart", print: "p-doc", places: [] }),
    held: { folder: "inner", fields: { agent: ["claude/rule/style.md", "on-b2"] } },
    folders: [{ ...folder("home", "root", "Home"), computer }, folder("inner", "home", "Claude")],
  });
  const SETTLE = "Go by its folder";

  for (const [computer, agent] of [
    ["this", ["claude/rule/style.md", "on-{computer}"]],
    ["everyone", ["claude/rule/style.md"]],
  ] as const)
    it(`has it say the computer of its folder, which is for ${computer}`, async (t) => {
      const answers = { "docs.setFields": { answer: "done" as const, items: [], things: [], print: null, review: null } };
      const { mine: page, press } = await card(t, inFolder(computer), { founds: true, answers });
      await press(SETTLE);
      assert.deepEqual(sent(page, "docs.setFields"), [{ items: [{ id: DOC, print: "p-doc", fields: { agent } }] }]);
    });

  it("leaves it as it is in the folder of another, locked or without docs.organize", async (t) => {
    for (const [computer, how] of [
      ["other", { founds: true }],
      ["this", { founds: true, locked: true }],
      ["this", {}],
    ] as const)
      assert.deepEqual(await hereDoes((await card(t, inFolder(computer), how)).frame), []);
  });

  it("says why it could not go by its folder", async (t) => {
    const answers = { "docs.setFields": refuses("denied") };
    const { frame, press } = await card(t, inFolder("this"), { founds: true, answers });
    await press(SETTLE);
    await says(frame, DENIED);
    assert.deepEqual(await hereDoes(frame), [SETTLE]);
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
