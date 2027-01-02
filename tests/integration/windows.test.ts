import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { FilesListArgs, ListOfFileCard } from "tisty-api";
import type { Answers } from "../../sdk/simulated.mjs";
import { becomes, called, count, filesIn, gave, offered, onScreen, places, quiet, radio, readable, says, sent, UNASKED } from "../agents.ts";
import { alerted, no } from "../answered.ts";
import { folderPage } from "../folder.ts";

type Page = Awaited<ReturnType<typeof folderPage>>;

const texts = (frame: Frame, selector: string) => frame.locator(selector).allTextContents();
const field = (frame: Frame, at: number) => frame.locator("dialog input[type=text]").nth(at);
const open = (frame: Frame) => count(frame, "dialog[open]");
const title = (frame: Frame) => frame.locator("dialog h2").allTextContents();

async function skillWindow(t: Parameters<typeof folderPage>[0], answers = {}) {
  const page = await folderPage(t, { ...gave("claude"), ...answers });
  await page.press("New skill");
  const { frame, inside } = page;
  return { ...page, name: field(frame, 0), about: field(frame, 1), make: inside("Create skill") };
}

const fill = async ({ name, about, mine }: Awaited<ReturnType<typeof skillWindow>>) => {
  await name.fill("sweep");
  await about.fill("Sweeps up");
  await quiet(mine);
};

const skillText = (level = "global", everyone = true) => {
  const address = `${level}/skill/sweep/SKILL.md`;
  return `---\nagent: ${everyone ? address : `[${address}, on-{computer}]`}\ntitle: ${level} · sweep/SKILL.md\n---\n---\nname: sweep\ndescription: Sweeps up\n---\n`;
};

describe("a page opened at one of its windows", () => {
  for (const [asked, shown] of [
    ["skill", "New skill"],
    ["skill-here", "New skill"],
    ["hook", "New hook"],
  ] as const)
    it(`starts with the one of ${asked}`, async (t) => {
      const { frame } = await folderPage(t, {}, { open: asked });
      assert.equal(await open(frame), 1);
      assert.deepEqual(await title(frame), [shown]);
    });

  it("keeps the one asked for later, not the one it opened at", async (t) => {
    const { frame, askedToOpen } = await folderPage(t, {}, { open: "skill" });
    await askedToOpen("hook");
    assert.deepEqual(await title(frame), ["New hook"]);
  });
});

describe("the window of a new skill", () => {
  it("opens over the page, with what it would write", async (t) => {
    const { frame, make } = await skillWindow(t);
    assert.deepEqual(await title(frame), ["New skill"]);
    await says(frame, "For all your computers.");
    await becomes(() => texts(frame, ".plan code"), [onScreen("~/.claude/skills/skill")]);
    assert.equal(await make.isDisabled(), true);
  });

  it("cannot make one with a name that does not fit or saying nothing", async (t) => {
    const { mine, name, about, make } = await skillWindow(t);
    await name.fill("SWEEP");
    assert.equal(await name.inputValue(), "sweep");
    assert.equal(await make.isDisabled(), true);
    await about.fill("   ");
    assert.equal(await make.isDisabled(), true);
    await about.fill("Sweeps up");
    assert.equal(await make.isDisabled(), false);
    await name.fill("sweep up");
    assert.equal(await make.isDisabled(), true);
    await name.press("Enter");
    await quiet(mine);
    assert.deepEqual(sent(mine, "docs.create"), []);
  });

  it("asks what would be written for the name and for whom", async (t) => {
    const card = await skillWindow(t);
    await card.name.fill("sweep");
    await radio(card.frame, "Only Claude Code").click();
    await becomes(() => texts(card.frame, ".plan code"), [onScreen("~/.claude/skills/sweep")]);
    await card.about.fill("Sweeps up");
    await card.make.click();
    await quiet(card.mine);
    assert.deepEqual(sent(card.mine, "docs.create"), [{ text: skillText("claude") }]);
  });

  it("makes it on Enter, closes and opens its document", async (t) => {
    const card = await skillWindow(t);
    await fill(card);
    await card.about.press("Enter");
    await quiet(card.mine);
    assert.deepEqual(sent(card.mine, "docs.create"), [{ text: skillText() }]);
    assert.equal(await open(card.frame), 0);
    assert.deepEqual(sent(card.mine, "ui.open"), [{ kind: "doc", id: "made" }]);
  });

  it("stays as it was when they decline", async (t) => {
    const card = await skillWindow(t);
    card.told.answer = "declined";
    await fill(card);
    await card.make.click();
    await quiet(card.mine);
    assert.equal(await open(card.frame), 1);
    assert.equal(await card.name.inputValue(), "sweep");
    assert.deepEqual(sent(card.mine, "ui.open"), []);
  });

  it("says inside why it was not made", async (t) => {
    const card = await skillWindow(t, { "docs.create": no });
    await fill(card);
    await card.make.click();
    await quiet(card.mine);
    assert.equal(called(card.mine, "docs.create")[0]?.refused, "denied");
    await alerted(card.frame, "dialog");
    assert.equal(await count(card.frame, "main [role=alert]"), 0);
    assert.equal(await open(card.frame), 1);
  });

  it("says what it would write could not be known", async (t) => {
    const card = await skillWindow(t, { "places.list": no });
    assert.equal(called(card.mine, "places.list").at(-1)?.refused, "denied");
    await alerted(card.frame, "dialog");
  });

  it("asks again what it would write when they try again", async (t) => {
    let shut = true;
    const { mine, frame, inside } = await skillWindow(t, {
      "places.list": () => (shut ? no() : places("claude")),
    });
    await alerted(frame, "dialog");
    shut = false;
    await inside("Try again").click();
    await quiet(mine);
    assert.equal(await count(frame, "dialog [role=alert]"), 0);
    assert.equal(await count(frame, ".plan li"), 1);
  });

  it("closes on Escape and on Cancel, and opens empty again", async (t) => {
    const { mine, frame, name, press, inside } = await skillWindow(t);
    await name.fill("sweep");
    await name.press("Escape");
    await becomes(() => open(frame), 0);
    await press("New skill");
    assert.equal(await field(frame, 0).inputValue(), "");
    await inside("Cancel").click();
    await becomes(() => open(frame), 0);
    assert.deepEqual(sent(mine, "docs.create"), []);
  });

  it("makes one for this computer alone when Tisty opens it so", async (t) => {
    const page = await folderPage(t);
    await page.askedToOpen("skill-here");
    await says(page.frame, "Only on this computer.");
    await field(page.frame, 0).fill("sweep");
    await field(page.frame, 1).fill("Sweeps up");
    await page.inside("Create skill").click();
    await quiet(page.mine);
    assert.deepEqual(sent(page.mine, "docs.create"), [{ text: skillText("global", false) }]);
  });

  it("stays as it is, with what it would write, when Tisty opens it again", async (t) => {
    const { mine, frame, name, askedToOpen } = await skillWindow(t);
    await name.fill("sweep");
    await quiet(mine);
    await askedToOpen("skill");
    assert.equal(await name.inputValue(), "sweep");
    assert.equal(await count(frame, ".plan li"), 1);
  });

  it("opens none by a name it does not know", async (t) => {
    const page = await folderPage(t);
    await page.askedToOpen("other");
    assert.equal(await open(page.frame), 0);
  });
});

async function hookWindow(t: Parameters<typeof folderPage>[0], answers = {}) {
  const page = await folderPage(t, { ...gave("claude"), ...answers });
  await page.press("New hook");
  const { frame, inside } = page;
  return {
    ...page,
    name: field(frame, 0),
    make: inside("Create"),
    ending: frame.locator("dialog .file-name select"),
    here: frame.locator("dialog label.check input"),
  };
}

const START = {
  sh: "#!/bin/sh\nexit 0\n",
  ps1: "exit 0\n",
  py: "import sys\n\nsys.exit(0)\n",
} as const;
interface HookSaid {
  readonly ending?: keyof typeof START;
  readonly everyone?: boolean;
  readonly event?: string;
  readonly tools?: string;
  readonly agent?: string;
}
const hookText = ({
  ending = process.platform === "darwin" ? "sh" : "ps1",
  everyone = false,
  event = "before-tool",
  tools = "shell",
  agent = "claude-code",
}: HookSaid = {}) => {
  const name = `guard.${ending}`;
  const address = `global/hook/${name}`;
  return `---\nagent: ${everyone ? address : `[${address}, on-{computer}]`}\ntitle: ${name}\nhook-event: ${event}\nhook-tools: ${tools}\nhook-timeout: 10\nhook-agents: [${agent}]\n---\n\`\`\`${ending}\n${START[ending]}\`\`\`\n`;
};

const made = async (page: Page, name = "Create") => {
  await page.inside(name).click();
  await quiet(page.mine);
};

describe("the window of a new hook", () => {
  it("starts before a terminal tool, for the assistants whose folder was given, on this computer", async (t) => {
    const { frame, here, make } = await hookWindow(t);
    assert.deepEqual(await title(frame), ["New hook"]);
    assert.equal(await here.isChecked(), true);
    assert.equal(await frame.locator("dialog fieldset input:checked").count(), 1);
    assert.equal(await make.isDisabled(), true);
  });

  for (const [given, agent] of [
    [["cursor"], "cursor"],
    [[], "claude-code"],
  ] as const)
    it(`starts with ${agent} when the folders given are ${JSON.stringify(given)}`, async (t) => {
      const page = await hookWindow(t, gave(...given));
      await page.name.fill("guard");
      await made(page);
      assert.deepEqual(sent(page.mine, "docs.create"), [{ text: hookText({ agent }) }]);
    });

  it("cannot make one with a bad name, no assistant or no time", async (t) => {
    const { mine, frame, name, make } = await hookWindow(t);
    await name.fill("MY HOOK");
    assert.equal(await name.inputValue(), "my hook");
    await says(frame, "Use lowercase letters, digits, dots, underscores or dashes");
    assert.equal(await make.isDisabled(), true);
    await name.press("Enter");
    await name.fill("guard");
    assert.equal(await make.isDisabled(), false);
    const seconds = frame.locator("dialog input[type=number]");
    await seconds.fill("0");
    assert.equal(await make.isDisabled(), true);
    await seconds.fill("10");
    await frame.locator("dialog fieldset input").first().uncheck();
    assert.equal(await make.isDisabled(), true);
    await quiet(mine);
    assert.deepEqual(sent(mine, "docs.create"), []);
  });

  it("sends what they chose, closes and opens its document", async (t) => {
    const page = await hookWindow(t);
    await page.name.fill("guard");
    await page.ending.selectOption("py");
    await page.here.uncheck();
    await page.frame.locator("dialog label.field select").first().selectOption("stop");
    await made(page);
    assert.deepEqual(sent(page.mine, "docs.create"), [
      { text: hookText({ ending: "py", everyone: true, event: "stop", tools: "any" }) },
    ]);
    assert.equal(await open(page.frame), 0);
    assert.deepEqual(sent(page.mine, "ui.open"), [{ kind: "doc", id: "made" }]);
  });

  it("makes it on Enter, and stays when they decline", async (t) => {
    const page = await hookWindow(t);
    page.told.answer = "declined";
    await page.name.fill("guard");
    await page.name.press("Enter");
    await quiet(page.mine);
    assert.deepEqual(sent(page.mine, "docs.create"), [{ text: hookText() }]);
    assert.equal(await open(page.frame), 1);
    assert.equal(await page.name.inputValue(), "guard");
  });

  it("says inside why it was not made", async (t) => {
    const page = await hookWindow(t, { "docs.create": no });
    await page.name.fill("guard");
    await made(page);
    assert.equal(called(page.mine, "docs.create")[0]?.refused, "denied");
    await alerted(page.frame, "dialog");
    assert.equal(await count(page.frame, "main [role=alert]"), 0);
  });

  it("closes on Escape and on Cancel", async (t) => {
    const { mine, frame, name, press, inside } = await hookWindow(t);
    await name.press("Escape");
    await becomes(() => open(frame), 0);
    await press("New hook");
    await inside("Cancel").click();
    await becomes(() => open(frame), 0);
    assert.deepEqual(sent(mine, "docs.create"), []);
  });
});

const BRING = "Bring one from your agents";
const LOOK_IN = "Look in the folder of another agent";
const SCRIPT = "echo '{\"decision\":1}'\n";
const runs = (command: string) => ({ matcher: "^(Bash|PowerShell)$", hooks: [{ type: "command", command, timeout: 10 }] });
const settings = (...commands: string[]) => JSON.stringify({ hooks: { PreToolUse: commands.map(runs) } });
const TWO = { "claude/settings.json": settings("~/.claude/hooks/guard.sh", "echo done"), "claude/hooks/guard.sh": SCRIPT };
const AWAY = { "claude/settings.json": settings("~/work/guard.sh") };

const guardText = [
  "---",
  "agent: [global/hook/guard.sh, on-{computer}]",
  "title: guard.sh",
  "hook-event: before-tool",
  "hook-tools: shell",
  "hook-timeout: 10",
  "hook-agents: [claude-code]",
  "---",
  "```sh",
  `${SCRIPT}\`\`\``,
  "",
].join("\n");

async function foundWindow(t: Parameters<typeof folderPage>[0], files: Parameters<typeof filesIn>[0], answers: Answers = {}) {
  const page = await hookWindow(t, { ...filesIn(files), ...answers });
  await page.inside(BRING).click();
  await quiet(page.mine);
  return page;
}

describe("the window that brings a hook", () => {
  it("lists what the assistants have, and offers to bring what can be", async (t) => {
    const { mine, frame } = await foundWindow(t, TWO);
    assert.deepEqual(await frame.locator("dialog li code").allTextContents(), ["guard.sh", "echo done"]);
    await says(frame, "Before a tool · Terminal · 10 s at most · Claude Code");
    await says(frame, "It seems to answer the agent");
    await says(frame, "It runs a command, not a script file.");
    assert.equal(await frame.locator("dialog li button").count(), 1);
    assert.deepEqual(sent(mine, "places.ask"), []);
  });

  it("lists those of every file of Copilot, when Tisty tells the files in parts", async (t) => {
    const hooks = (command: string) => JSON.stringify({ hooks: { preToolUse: [{ bash: command }] } });
    const files = filesIn({ "copilot/hooks/a.json": hooks("echo one"), "copilot/hooks/b.json": hooks("echo two") });
    const list = files["files.list"] as (asked: FilesListArgs) => ListOfFileCard;
    const parted = (asked: FilesListArgs): ListOfFileCard => {
      const [first, ...others] = list(asked).items;
      return asked.after === undefined ? { items: first ? [first] : [], next: others.length > 0 ? "2" : null } : { items: others, next: null };
    };
    const page = await hookWindow(t, { ...files, "files.list": parted });
    await page.inside(BRING).click();
    await quiet(page.mine);
    assert.deepEqual(await page.frame.locator("dialog li code").allTextContents(), ["echo one", "echo two"]);
  });

  it("brings the one they press, closes and opens it", async (t) => {
    const page = await foundWindow(t, TWO);
    await made(page, "Bring it");
    assert.deepEqual(sent(page.mine, "docs.create"), [{ text: guardText }]);
    assert.equal(await open(page.frame), 0);
    assert.deepEqual(sent(page.mine, "ui.open"), [{ kind: "doc", id: "made" }]);
  });

  it("says that Tisty no longer asks for one they already declined", async (t) => {
    const page = await foundWindow(t, TWO);
    page.told.answer = "declined";
    await made(page, "Bring it");
    assert.match(await page.frame.locator("dialog [role=alert]").innerText(), UNASKED);
    assert.equal(await open(page.frame), 1);
  });

  it("says inside why one was not brought", async (t) => {
    const page = await foundWindow(t, TWO, { "docs.create": no });
    await made(page, "Bring it");
    assert.equal(called(page.mine, "docs.create")[0]?.refused, "denied");
    await alerted(page.frame, "dialog");
  });

  it("does not bring one that holds a secret", async (t) => {
    const { frame } = await foundWindow(t, { ...TWO, "claude/hooks/guard.sh": "SECRET" });
    await says(frame, "Its script reads like it holds a credential");
    assert.equal(await frame.locator("dialog li button").count(), 0);
  });

  it("has them choose a script that is in no folder given, and then offers to bring it", async (t) => {
    const chosen = { ...readable("picked"), kind: "files" as const, title: "guard.sh", suggested: null, once: true };
    const page = await foundWindow(t, { ...AWAY, "picked/": SCRIPT }, { "places.ask": { answer: "done", items: [chosen] } });
    await says(page.frame, "Its script is not in the folders you gave.");
    await page.inside("Choose its script").click();
    await quiet(page.mine);
    assert.deepEqual(sent(page.mine, "places.ask"), [{ kind: "files", uses: ["read"], once: true, endings: ["sh"] }]);
    await says(page.frame, "It seems to answer the agent");
    await made(page, "Bring it");
    assert.deepEqual(sent(page.mine, "docs.create"), [{ text: guardText }]);
  });

  it("does not take another file for its script", async (t) => {
    const chosen = { ...readable("picked"), kind: "files" as const, title: "other.sh", suggested: null, once: true };
    const page = await foundWindow(t, AWAY, { "places.ask": { answer: "done", items: [chosen] } });
    await page.inside("Choose its script").click();
    await quiet(page.mine);
    assert.match(await page.frame.locator("dialog [role=alert]").innerText(), /choose guard\.sh/);
    assert.equal(await offered(page.frame, "Bring it"), false);
  });

  it("says there are none in the folders given, and has them let others be looked in", async (t) => {
    const { mine, frame, inside } = await foundWindow(t, { "claude/CLAUDE.md": "x" });
    await says(frame, "In the folders you gave, your agents have no hooks of their own.");
    await inside(LOOK_IN).click();
    await quiet(mine);
    const [asked] = sent(mine, "places.ask") as { uses: string[]; suggest: { place: string }[] }[];
    assert.deepEqual(asked?.uses, ["read"]);
    assert.equal(asked?.suggest.some(({ place }) => place === "claude"), false);
    assert.equal(asked?.suggest.some(({ place }) => place === "codex"), true);
  });

  it("asks for a folder first when none may be looked in, and does not open when they say no", async (t) => {
    const { mine, frame, inside } = await hookWindow(t);
    await inside(BRING).click();
    await quiet(mine);
    assert.equal(sent(mine, "places.ask").length, 1);
    assert.deepEqual(await title(frame), ["New hook"]);
  });

  it("says inside why they could not be listed", async (t) => {
    const { mine, frame } = await foundWindow(t, TWO, { "files.read": no });
    assert.equal(called(mine, "files.read").some(({ refused }) => refused === "denied"), true);
    await alerted(frame, "dialog");
    assert.equal(await offered(frame, "Bring it"), false);
  });

  for (const lacked of ["docs.add", "files.read"])
    it(`is not offered without ${lacked}`, async (t) => {
      const { frame } = await folderPage(t, filesIn(TWO), { without: [lacked], open: "hook" });
      assert.equal(await offered(frame, BRING), false);
    });

  it("goes back to the new hook on Cancel, and closes on Escape", async (t) => {
    const { mine, frame, inside } = await foundWindow(t, TWO);
    await inside("Cancel").click();
    await becomes(() => title(frame), ["New hook"]);
    await inside(BRING).click();
    await quiet(mine);
    await frame.locator("dialog li button").press("Escape");
    await becomes(() => open(frame), 0);
  });
});
