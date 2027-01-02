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
  docCard,
  eventually,
  folder,
  founded,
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
import { sidebar, told } from "../sidebar.ts";

const listed = (...items: readonly AgentRow[]) => ({ items, next: null });

const RULE = "---\nagent: claude/rule/CLAUDE.md\ntitle: claude · CLAUDE.md\n---\n";

describe("a new rule", () => {
  const answers = (over: Answers = {}): Answers => ({
    "agents.list": listed(),
    "docs.create": founded(),
    ...over,
  });

  it("is made as any document, and opens", async (t) => {
    const { mine, run } = await sidebar(t, { answers: answers() });
    assert.equal((await run("rule-new", "claude")).ok, true);
    assert.deepEqual(sent(mine, "docs.create"), [{ text: RULE, leaveTaken: true }]);
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "made" }]);
  });

  it("opens nothing when they decline", async (t) => {
    const { mine, run } = await sidebar(t, {
      answers: answers({ "docs.create": founded("declined") }),
    });
    assert.equal((await run("rule-new", "claude")).ok, true);
    assert.deepEqual(called(mine, "ui.open"), []);
  });

  it("fails with what Tisty says when it is denied", async (t) => {
    const { mine, run } = await sidebar(t, { answers: answers({ "docs.create": no }) });
    assert.equal((await run("rule-new", "claude")).refused?.message, "denied");
    assert.equal(called(mine, "docs.create")[0]?.refused, "denied");
  });

  it("opens the one that assistant has where there is no room for one more", async (t) => {
    const there = row("there", { level: "codex", name: "AGENTS.md" });
    const { mine, run } = await sidebar(t, { answers: answers({ "agents.list": listed(there) }) });
    assert.equal((await run("rule-new", "codex")).ok, true);
    assert.deepEqual(called(mine, "docs.create"), []);
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "there" }]);
  });

  it("is not made when what the folder holds cannot be read, nor for an assistant with no rule of its own", async (t) => {
    const unread = await sidebar(t, { answers: answers({ "agents.list": refuses("busy") }) });
    assert.equal((await unread.run("rule-new", "codex")).ok, false);
    const none = await sidebar(t, { answers: answers() });
    assert.equal((await none.run("rule-new", "cursor")).ok, false);
    for (const { mine } of [unread, none]) assert.deepEqual(called(mine, "docs.create"), []);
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

describe("a rule copied to another assistant", () => {
  const CODEX = row("codex-main", { level: "codex", name: "AGENTS.md" });
  const MINE = row("codex-mine", { level: "codex", name: "AGENTS.md", everyone: false });
  const answers = (over: Answers = {}): Answers => ({
    "agents.list": listed(CODEX),
    "docs.get": ({ id }) =>
      readOf(
        id === DOC
          ? "---\nagent: global/rule/style.md\n---\nUse tabs\n"
          : "---\nagent: codex/rule/AGENTS.md\n---\nMine\n",
      ),
    ...over,
  });
  const open = (t: Parameters<typeof card>[0], over?: Answers) =>
    card(t, { shown: doc({ copyTo: ["codex"] }) }, { answers: answers(over) });
  const COPY = "Copy to Codex's rule";

  it("goes at the end of the one it has", async (t) => {
    const { mine, frame, press } = await open(t);
    await press(COPY);
    assert.deepEqual(asked(mine), [{ method: "docs.append", args: { id: "codex-main", text: "Use tabs" } }]);
    await says(frame, "Added to Codex's rule, as an edit of yours.");
  });

  it("goes to the one of this computer before the one for all, and to none of another computer", async (t) => {
    for (const [computer, id] of [["this", "codex-mine"], ["other", "codex-main"]] as const) {
      const { mine, press } = await open(t, {
        "agents.list": listed(CODEX, MINE),
        "docs.listFolders": { items: [{ ...folder("home", "root"), computer }], next: null },
        "docs.list": { items: [docCard("codex-mine", "home")], apart: [], next: null },
      });
      await press(COPY);
      assert.deepEqual(sent(mine, "docs.append"), [{ id, text: "Use tabs" }]);
    }
  });

  it("is a new document where it has none", async (t) => {
    const { mine, press } = await open(t, { "agents.list": listed() });
    await press(COPY);
    assert.deepEqual(sent(mine, "docs.create"), [
      { text: "---\nagent: codex/rule/AGENTS.md\ntitle: codex · AGENTS.md\n---\nUse tabs\n" },
    ]);
  });

  it("says to bring the file that assistant has when that is what is in the way, and else what Tisty says", async (t) => {
    for (const [tries, said] of [
      [true, "Codex already has a rules file outside Tisty. Bring it in with “Bring another file”, then copy the rule again."],
      [false, "What Tisty says of unfit"],
    ] as const) {
      const { frame, press } = await open(t, {
        "agents.list": listed(),
        "docs.create": (args) => (args.try && tries ? founded() : refuses("unfit")()),
      });
      await press(COPY);
      await says(frame, said);
    }
  });

  it("says why when it is denied, and does not say it was added", async (t) => {
    const { mine, frame, press } = await open(t, { "docs.append": no });
    await press(COPY);
    assert.equal(called(mine, "docs.append")[0]?.refused, "denied");
    await alerted(frame);
    assert.equal(await frame.getByText("Added to Codex's rule").count(), 0);
  });

  for (const [how, body, said] of [
    ["is there already", "Use tabs\n", "Codex's rule already has this text."],
    ["says nothing", " \n", "This rule is empty: there is nothing to copy."],
  ] as const)
    it(`asks nothing when it ${how}, and says so`, async (t) => {
      const { mine, frame, press } = await open(t, { "docs.get": readOf(`---\nagent: a\n---\n${body}`) });
      await press(COPY);
      assert.deepEqual(asked(mine), []);
      await says(frame, said);
    });

  it("reads the other again when it could not be read before", async (t) => {
    let broken = true;
    const { mine, press } = await open(t, {
      "docs.get": ({ id }) => {
        if (id !== DOC && broken) return refuses("busy")();
        return readOf(id === DOC ? "---\nagent: a\n---\nUse tabs\n" : "---\nagent: b\n---\nMine\n");
      },
    });
    broken = false;
    await press(COPY);
    assert.deepEqual(sent(mine, "docs.append"), [{ id: "codex-main", text: "Use tabs" }]);
  });
});

describe("whom a skill is for", () => {
  const rows = [skillRow("tidy", { id: DOC }), skillRow("tidy", { id: "more", name: "tidy/more.md" })];
  const moved = {
    items: [
      { id: DOC, fields: { agent: "claude/skill/tidy/SKILL.md" } },
      { id: "more", fields: { agent: "claude/skill/tidy/more.md" } },
    ],
  };
  const open = async (t: Parameters<typeof card>[0], over: Answers = {}) => {
    const page = await card(t, { shown: skillDoc() }, { answers: { "agents.list": listed(...rows), ...over } });
    await page.press("Change");
    await radio(page.frame, "Only Claude Code").click();
    await becomes(() => button(page.frame, "Save").isDisabled(), false);
    await page.press("Save");
    return page;
  };

  it("changes in every file of it at once", async (t) => {
    const { mine } = await open(t);
    assert.deepEqual(asked(mine), [{ method: "docs.setFields", args: moved }]);
  });

  it("changes alike in one of this computer", async (t) => {
    const { mine } = await open(t, {
      "agents.list": listed(...rows.map((one) => ({ ...one, everyone: false }))),
      "docs.listFolders": { items: [{ ...folder("home", "root"), computer: "this" }], next: null },
      "docs.list": { items: rows.map(({ id }) => docCard(id, "home")), apart: [], next: null },
    });
    assert.deepEqual(asked(mine), [{ method: "docs.setFields", args: moved }]);
  });

  it("says why when it is denied", async (t) => {
    const { mine, frame } = await open(t, { "docs.setFields": no });
    assert.equal(called(mine, "docs.setFields")[0]?.refused, "denied");
    await alerted(frame);
  });

  it("asks nothing when another has its name, or it has more files than go at once, and says so", async (t) => {
    const twin = skillRow("tidy", { id: "twin", level: "claude" });
    const many = Array.from({ length: 50 }, (_, at) => skillRow("tidy", { id: `m${at}`, name: `tidy/${at}.md` }));
    for (const [more, said] of [
      [[twin], "There is already a skill named tidy here."],
      [many, "The skill tidy has more than 50 files"],
    ] as const) {
      const { mine, frame } = await open(t, { "agents.list": listed(...rows, ...more) });
      assert.deepEqual(asked(mine), []);
      await says(frame, said);
    }
  });
});

describe("the skills some assistant does not get", () => {
  const two = ["tidy", "plan"].map((name) => skillRow(name, { level: "shared" }));
  const short = {
    "agents.list": listed(...two),
    "agents.getReaders": {
      readers: [],
      short: two.map(({ id, label }) => ({ id, name: label, readers: ["Codex"], left: false })),
    },
  };
  const all = two.map(({ id }) => ({ id, fields: { agent: `global/skill/${id}/SKILL.md` } }));
  const LEAVE = "Leave them as they are";

  it("are given with one question for all of them, or one by one", async (t) => {
    const { mine, press } = await folderPage(t, short);
    await press("Give them to all");
    await press("Give it to all");
    assert.deepEqual(sent(mine, "docs.setFields"), [{ items: all }, { items: [all[0]] }]);
  });

  it("say why when it is denied", async (t) => {
    const { mine, frame, press } = await folderPage(t, { ...short, "docs.setFields": no });
    await press("Give them to all");
    assert.equal(called(mine, "docs.setFields")[0]?.refused, "denied");
    await alerted(frame);
  });

  it("are kept as left, and are not said again on the page nor in the sidebar", async (t) => {
    const kept = new Map<string, unknown>();
    const store: Answers = {
      ...short,
      "store.getAll": ({ key = "" }) => ({
        items: [...kept].map(([doc, value]) => ({ key, of: { doc }, value: value as string, synced: false })),
        next: null,
      }),
      "store.set": ({ of, value }) => {
        if (of && "doc" in of && of.doc) kept.set(of.doc, value);
        return null;
      },
    };
    const { mine, frame, press } = await folderPage(t, store);
    await press(LEAVE);
    assert.deepEqual(
      sent(mine, "store.set"),
      two.map(({ id }) => ({ key: "left-short", of: { doc: id }, value: true })),
    );
    await eventually(async () => (await frame.getByText("Skills Claude Code does not get").count()) === 0, "they are gone");
    const side = await sidebar(t, { answers: store });
    assert.doesNotMatch(JSON.stringify(told(side.mine).at(-1)), /"skills-short"/);
  });

  it("are not left without store.own, and can still be given", async (t) => {
    const { frame } = await folderPage(t, short, { without: ["store.own"] });
    assert.equal(await button(frame, LEAVE).count(), 0);
    assert.equal(await button(frame, "Give them to all").count(), 1);
  });
});

describe("the header of a skill", () => {
  const open = async (t: Parameters<typeof card>[0], about: string, over: Answers = {}) => {
    const page = await card(t, { shown: skillDoc(), body: skillBody() }, { answers: over });
    await button(page.frame, "Change").first().click();
    await page.frame.locator(".ask textarea").fill(about);
    await page.press("Save header");
    return page;
  };

  it("says it in the header its words begin with, over what was read and on one line", async (t) => {
    const { mine } = await open(t, "Sweeps\n  up ");
    assert.deepEqual(asked(mine), [
      {
        method: "docs.setFields",
        args: { items: [{ id: DOC, print: "p1", header: "words", fields: { name: "tidy", description: "Sweeps up" } }] },
      },
    ]);
  });

  it("says why when it is denied", async (t) => {
    const { mine, frame } = await open(t, "Sweeps", { "docs.setFields": no });
    assert.equal(called(mine, "docs.setFields")[0]?.refused, "denied");
    await alerted(frame);
  });
});
