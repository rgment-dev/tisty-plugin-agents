import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AgentRow } from "tisty-api";
import { type Answers, refuses } from "../../sdk/simulated.mjs";
import {
  asked,
  becomes,
  button,
  called,
  card,
  DOC,
  doc,
  radio,
  readOf,
  row,
  says,
  sent,
  skillBody,
  skillDoc,
} from "../agents.ts";
import { alerted, no } from "../answered.ts";
import { folderPage, skillRow } from "../folder.ts";
import { sidebar } from "../sidebar.ts";

type Ends = "done" | "declined";
const founded = (answer: Ends = "done") => ({
  answer,
  id: answer === "done" ? "made" : "",
  print: "",
  entry: null,
  review: null,
  things: [],
});
const settled = (answer: Ends = "done") => ({ answer, things: [], print: null, review: null });
const listed = (...items: readonly AgentRow[]) => ({ items, next: null });

const RULE = "---\nagent: claude/rule/CLAUDE.md\ntitle: claude · CLAUDE.md\n---\n";

describe("a new rule, where the plugin may add documents", () => {
  const answers = (over: Answers = {}): Answers => ({
    "agents.list": listed(),
    "docs.create": founded(),
    ...over,
  });

  it("is made as any document, and opens", async (t) => {
    const { mine, run } = await sidebar(t, { founds: true, answers: answers() });
    assert.equal((await run("rule-new", "claude")).ok, true);
    assert.deepEqual(sent(mine, "docs.create"), [{ text: RULE }]);
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "made" }]);
    assert.deepEqual(called(mine, "agents.createRule"), []);
  });

  it("opens nothing when they decline", async (t) => {
    const { mine, run } = await sidebar(t, {
      founds: true,
      answers: answers({ "docs.create": founded("declined") }),
    });
    assert.equal((await run("rule-new", "claude")).ok, true);
    assert.deepEqual(called(mine, "ui.open"), []);
  });

  it("fails with what Tisty says when it is denied", async (t) => {
    const { mine, run } = await sidebar(t, { founds: true, answers: answers({ "docs.create": no }) });
    assert.equal((await run("rule-new", "claude")).refused?.message, "denied");
    assert.equal(called(mine, "docs.create")[0]?.refused, "denied");
    assert.deepEqual(called(mine, "agents.createRule"), []);
  });

  it("is asked for as before where there is no room for one more", async (t) => {
    const there = row("there", { level: "codex", name: "AGENTS.md" });
    const { mine, run } = await sidebar(t, { founds: true, answers: answers({ "agents.list": listed(there) }) });
    await run("rule-new", "codex");
    assert.deepEqual(called(mine, "docs.create"), []);
    assert.deepEqual(sent(mine, "agents.createRule"), [{ to: "codex" }]);
  });

  it("is asked for as before when what the folder holds cannot be read, or another one goes to its file", async (t) => {
    for (const over of [{ "agents.list": refuses("busy") }, { "docs.create": refuses("unfit") }]) {
      const { mine, run } = await sidebar(t, { founds: true, answers: answers(over) });
      assert.equal((await run("rule-new", "codex")).ok, true);
      assert.deepEqual(sent(mine, "agents.createRule"), [{ to: "codex" }]);
    }
  });
});

describe("a new skill or hook", () => {
  async function skillWindow(t: Parameters<typeof folderPage>[0], answers: Answers = {}) {
    const page = await folderPage(t, answers);
    await page.press("New skill");
    const field = (at: number) => page.frame.locator("dialog input[type=text]").nth(at);
    await field(0).fill("sweep");
    await field(1).fill("Sweeps up");
    await page.inside("Create skill").click();
    return page;
  }

  it("is made as any document, closes and opens", async (t) => {
    const { mine, frame } = await skillWindow(t);
    await becomes(() => sent(mine, "ui.open"), [{ kind: "doc", id: "made" }]);
    assert.deepEqual(sent(mine, "docs.create"), [
      {
        text: "---\nagent: global/skill/sweep/SKILL.md\ntitle: global · sweep/SKILL.md\n---\n---\nname: sweep\ndescription: Sweeps up\n---\n",
      },
    ]);
    assert.equal(await frame.locator("dialog[open]").count(), 0);
  });

  it("says inside why it was not made", async (t) => {
    const { mine, frame } = await skillWindow(t, { "docs.create": no });
    await alerted(frame, "dialog");
    assert.equal(called(mine, "docs.create")[0]?.refused, "denied");
  });

  it("says inside that one for all is called so, without asking", async (t) => {
    const { mine, frame } = await skillWindow(t, { "agents.list": listed(skillRow("sweep", { level: "claude" })) });
    await becomes(
      () => frame.locator("dialog [role=alert]").allTextContents(),
      ["There is already a skill named sweep here."],
    );
    assert.deepEqual(called(mine, "docs.create"), []);
  });

  it("is made though one of a computer alone is called so", async (t) => {
    const { mine } = await skillWindow(t, { "agents.list": listed(skillRow("sweep", { everyone: false })) });
    await becomes(() => called(mine, "docs.create").length, 1);
  });

  it("says inside that a hook is called so, without asking", async (t) => {
    const name = process.platform === "darwin" ? "guard.sh" : "guard.ps1";
    const { mine, frame, press, inside } = await folderPage(t, {
      "agents.list": listed(row("guard", { kind: "hook", name })),
    });
    await press("New hook");
    await frame.locator("dialog input[type=text]").first().fill("guard");
    await inside("Create").click();
    await becomes(
      () => frame.locator("dialog [role=alert]").allTextContents(),
      ["You already have a hook with that name."],
    );
    assert.deepEqual(called(mine, "docs.create"), []);
  });
});

describe("a rule copied to another assistant, where the plugin may add documents", () => {
  const CODEX = row("codex-main", { level: "codex", name: "AGENTS.md" });
  const answers = (over: Answers = {}): Answers => ({
    "agents.list": listed(CODEX),
    "docs.get": ({ id }) =>
      readOf(
        id === DOC
          ? "---\nagent: global/rule/style.md\n---\nUse tabs\n"
          : "---\nagent: codex/rule/AGENTS.md\n---\nMine\n",
      ),
    "docs.append": founded(),
    "docs.create": founded(),
    ...over,
  });
  const open = (t: Parameters<typeof card>[0], over?: Answers) =>
    card(t, { shown: doc({ copyTo: ["codex"] }) }, { founds: true, answers: answers(over) });
  const COPY = "Copy to Codex's rule";

  it("goes at the end of the one it has", async (t) => {
    const { mine, frame, press } = await open(t);
    await press(COPY);
    assert.deepEqual(sent(mine, "docs.append"), [{ id: "codex-main", text: "Use tabs" }]);
    assert.deepEqual(asked(mine), []);
    await says(frame, "Added to Codex's rule, as an edit of yours.");
  });

  it("is a new document where it has none", async (t) => {
    const { mine, press } = await open(t, { "agents.list": listed() });
    await press(COPY);
    assert.deepEqual(sent(mine, "docs.create"), [
      { text: "---\nagent: codex/rule/AGENTS.md\ntitle: codex · AGENTS.md\n---\nUse tabs\n" },
    ]);
  });

  it("says why as before when that assistant has a file nobody brought", async (t) => {
    const { mine, frame, press } = await open(t, {
      "agents.list": listed(),
      "docs.create": refuses("unfit"),
      "agents.copyRule": refuses("missing"),
    });
    await press(COPY);
    assert.deepEqual(asked(mine), [{ method: "agents.copyRule", args: { id: DOC, to: "codex" } }]);
    await says(frame, "What Tisty says of missing");
  });

  it("says why when it is denied, and does not say it was added", async (t) => {
    const { mine, frame, press } = await open(t, { "docs.append": no });
    await press(COPY);
    assert.equal(called(mine, "docs.append")[0]?.refused, "denied");
    await alerted(frame);
    assert.equal(await frame.getByText("Added to Codex's rule").count(), 0);
  });

  it("is asked for as before when it is there already, or the other cannot be read", async (t) => {
    for (const get of [
      () => readOf("---\nagent: codex/rule/AGENTS.md\n---\nUse tabs\n"),
      ({ id }: { id: string }) => (id === DOC ? readOf("---\nagent: a\n---\nUse tabs\n") : no()),
    ]) {
      const { mine, press } = await open(t, { "docs.get": get });
      await press(COPY);
      assert.deepEqual(asked(mine), [{ method: "agents.copyRule", args: { id: DOC, to: "codex" } }]);
      assert.deepEqual(called(mine, "docs.append"), []);
    }
  });
});

describe("whom a skill is for, where the plugin may order documents", () => {
  const rows = [skillRow("tidy", { id: DOC }), skillRow("tidy", { id: "more", name: "tidy/more.md" })];
  const moved = {
    items: [
      { id: DOC, fields: { agent: "claude/skill/tidy/SKILL.md" } },
      { id: "more", fields: { agent: "claude/skill/tidy/more.md" } },
    ],
  };
  const open = async (t: Parameters<typeof card>[0], over: Answers = {}) => {
    const page = await card(
      t,
      { shown: skillDoc() },
      { founds: true, answers: { "agents.list": listed(...rows), "docs.setFields": settled(), ...over } },
    );
    await page.press("Change");
    await radio(page.frame, "Only Claude Code").click();
    await becomes(() => button(page.frame, "Save").isDisabled(), false);
    await page.press("Save");
    return page;
  };

  it("changes in every file of it at once", async (t) => {
    const { mine } = await open(t);
    assert.deepEqual(sent(mine, "docs.setFields"), [moved]);
    assert.deepEqual(asked(mine), []);
  });

  it("says why when it is denied", async (t) => {
    const { mine, frame } = await open(t, { "docs.setFields": no });
    assert.equal(called(mine, "docs.setFields")[0]?.refused, "denied");
    await alerted(frame);
  });

  it("is asked for as before for one of this computer, which changes folder too", async (t) => {
    const here = rows.map((one) => ({ ...one, everyone: false }));
    const { mine } = await open(t, { "agents.list": listed(...here) });
    assert.deepEqual(asked(mine), [{ method: "agents.moveSkill", args: { id: DOC, to: "claude" } }]);
    assert.deepEqual(called(mine, "docs.setFields"), []);
  });
});

describe("the skills some assistant does not get, where the plugin may order documents", () => {
  const two = ["tidy", "plan"].map((name) => skillRow(name, { level: "shared" }));
  const short = {
    "agents.list": listed(...two),
    "agents.getReaders": {
      readers: [],
      short: two.map(({ id, label }) => ({ id, name: label, readers: ["Codex"], left: false })),
    },
    "docs.setFields": settled(),
  };
  const all = two.map(({ id }) => ({ id, fields: { agent: `global/skill/${id}/SKILL.md` } }));

  it("are given with one question for all of them, or one by one", async (t) => {
    const { mine, press } = await folderPage(t, short, { founds: true });
    await press("Give them to all");
    await press("Give it to all");
    assert.deepEqual(sent(mine, "docs.setFields"), [{ items: all }, { items: [all[0]] }]);
    for (const one of ["agents.resolveShort", "agents.moveSkill"]) assert.deepEqual(called(mine, one), []);
  });

  it("say why when it is denied", async (t) => {
    const { mine, frame, press } = await folderPage(t, { ...short, "docs.setFields": no }, { founds: true });
    await press("Give them to all");
    assert.equal(called(mine, "docs.setFields")[0]?.refused, "denied");
    await alerted(frame);
  });

  it("are left so with the call of before, the only one that keeps it", async (t) => {
    const { mine, press } = await folderPage(t, short, { founds: true });
    await press("Leave them as they are");
    assert.deepEqual(sent(mine, "agents.resolveShort"), [{ ids: ["tidy", "plan"], answer: "leave" }]);
    assert.deepEqual(called(mine, "docs.setFields"), []);
  });
});

describe("the header of a skill, where the plugin may order documents", () => {
  const open = async (t: Parameters<typeof card>[0], about: string, body = skillBody(), over: Answers = {}) => {
    const answers = { "docs.setFields": settled(), "agents.setHeader": { answer: "done" }, ...over } as Answers;
    const page = await card(t, { shown: skillDoc(), body }, { founds: true, answers: { "agents.list": listed(), ...answers } });
    await button(page.frame, "Change").first().click();
    await page.frame.locator(".ask textarea").fill(about);
    await page.press("Save header");
    return page;
  };

  it("says it in the header its words begin with, over what was read", async (t) => {
    const { mine } = await open(t, "Sweeps");
    assert.deepEqual(sent(mine, "docs.setFields"), [
      { items: [{ id: DOC, print: "p1", header: "words", fields: { name: "tidy", description: "Sweeps" } }] },
    ]);
    assert.deepEqual(called(mine, "agents.setHeader"), []);
  });

  it("says why when it is denied", async (t) => {
    const { mine, frame } = await open(t, "Sweeps", skillBody(), { "docs.setFields": no });
    assert.equal(called(mine, "docs.setFields")[0]?.refused, "denied");
    await alerted(frame);
  });

  it("is asked for as before when it is longer than a field, or on more than a line", async (t) => {
    for (const about of ["a".repeat(1001), "one\ntwo"]) {
      const { mine } = await open(t, about);
      assert.equal(called(mine, "agents.setHeader").length, 1);
      assert.deepEqual(called(mine, "docs.setFields"), []);
    }
  });
});
