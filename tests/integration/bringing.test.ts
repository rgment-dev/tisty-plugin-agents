import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { FilesListArgs } from "tisty-api";
import { type Answers, refuses } from "../../sdk/simulated.mjs";
import { SYNCED_PLACES } from "../../src/core/suggested.ts";
import { called, filesIn, founded, gave, given, offered, quiet, readable, says, sent } from "../agents.ts";
import { DENIED, no } from "../answered.ts";
import { folderPage, UNBROUGHT } from "../folder.ts";

const FILES = {
  "claude/CLAUDE.md": "Be brief\n",
  "claude/projects/one/memory/likes.md": "Tabs\n",
  "agents/skills/tidy/SKILL.md": "---\nname: tidy\ndescription: Tidies\n---\n",
  "agents/skills/tidy/list.md": "One\n",
};
const held = filesIn(FILES);
const ticks = (frame: Frame) =>
  frame.locator("dialog label").evaluateAll((all) =>
    all.map((one) => `${one.querySelector("input")?.checked ? "x" : "-"} ${[...one.children].map((each) => each.textContent).filter(Boolean).join(" | ")}`),
  );
const pick = (frame: Frame, name: string) => frame.locator("dialog label", { hasText: name }).click();
const madeOf = (all: readonly unknown[]) => all.map((one) => /agent: \[([^,]+)/.exec((one as { text: string }).text)?.[1]);

describe("the window to bring files", () => {
  it("tells what each is, by assistant, with nothing ticked", async (t) => {
    const { frame, press } = await folderPage(t, held);
    await press("Bring another file");
    assert.deepEqual(await ticks(frame), [
      "- CLAUDE.md | Rule",
      "- projects/one/memory/likes.md | Agent memory",
      "- tidy | Skill · 2 files",
    ]);
    assert.deepEqual(await frame.locator("dialog legend").allTextContents(), ["Claude", "Codex"]);
    assert.equal(await frame.locator("dialog .main").isEnabled(), false);
  });

  it("comes with what is new ticked on looking again, but for the memories", async (t) => {
    const { frame, press } = await folderPage(t, held);
    await press("Look again");
    assert.deepEqual(
      (await ticks(frame)).map((one) => one[0]),
      ["x", "-", "x"],
    );
  });

  it("makes a document of each file they ticked, the one that heads a skill first, and closes", async (t) => {
    const { mine, frame, press, inside } = await folderPage(t, held);
    await press("Bring another file");
    await pick(frame, "tidy");
    await inside("Bring").click();
    await quiet(mine);
    const made = sent(mine, "docs.create");
    assert.deepEqual(madeOf(made), ["codex/skill/tidy/SKILL.md", "codex/skill/tidy/list.md"]);
    assert.deepEqual(made[1], {
      text: "---\nagent: [codex/skill/tidy/list.md, on-{computer}]\ntitle: codex · tidy/list.md\n---\nOne\n",
      leaveTaken: true,
    });
    assert.equal(await frame.locator("dialog[open]").count(), 0);
  });

  it("ends at the first no, and stays", async (t) => {
    const { mine, frame, told, press, inside } = await folderPage(t, held);
    await press("Look again");
    told.answer = "declined";
    await inside("Bring").click();
    await quiet(mine);
    assert.equal(called(mine, "docs.create").length, 1);
    assert.equal(await frame.locator("dialog[open]").count(), 1);
  });

  it("tells which did not come in and why, and goes on with the rest", async (t) => {
    const answers = {
      ...filesIn({
        "claude/CLAUDE.md": "SECRET\n",
        "claude/rules/a#.md": "a\n",
        "claude/rules/late.md": "b\n",
        "claude/rules/plain.md": "c\n",
      }),
      "docs.create": ({ text }: { text: string }) => (text.includes("late") ? refuses("unfit")() : founded()),
    };
    const { mine, frame, press, inside } = await folderPage(t, answers);
    await press("Look again");
    await inside("Bring").click();
    await quiet(mine);
    assert.deepEqual(madeOf(sent(mine, "docs.create")), ["claude/rule/rules/late.md", "claude/rule/rules/plain.md"]);
    const left = await frame.locator("dialog .stayed li").allTextContents();
    assert.equal(left.length, 3);
    assert.equal(left[0], "CLAUDE.mdIt looks like it holds a credential, such as a key or a token, so it stays out.");
    assert.equal(left[1], "rules/a#.mdIts name cannot be kept as an agent document.");
  });

  it("says which Tisty takes for a secret, and which could not be read", async (t) => {
    const secret = { ...held, "docs.create": refuses("unfit", { cause: "secret" }) };
    for (const [answers, told] of [
      [secret, /^CLAUDE\.mdIt looks like it holds a credential/],
      [{ ...held, "files.read": no }, new RegExp(`^CLAUDE\\.md.*${DENIED}`)],
    ] as const) {
      const { frame, mine, press, inside } = await folderPage(t, answers);
      await press("Bring another file");
      await pick(frame, "CLAUDE.md");
      await inside("Bring").click();
      await quiet(mine);
      assert.match((await frame.locator("dialog .stayed li").allTextContents()).join(), told);
    }
  });

  it("leaves a skill out whole when the file that heads it does not come in", async (t) => {
    const { mine, frame, press, inside } = await folderPage(t, { ...held, "docs.create": no });
    await press("Bring another file");
    await pick(frame, "tidy");
    await inside("Bring").click();
    await quiet(mine);
    assert.equal(called(mine, "docs.create").length, 1);
    assert.equal(await frame.locator("dialog .stayed li").count(), 1);
  });

  it("says that all are in Agents, when they are", async (t) => {
    const { frame, press } = await folderPage(t, filesIn({ "claude/keybindings.json": "{}" }));
    await press("Look again");
    await says(frame, "Every agent file on this computer is already in Agents.");
  });

  it("offers nothing of Gemini's while all it says is where to read Tisty's", async (t) => {
    const { mine, frame, askedToOpen } = await folderPage(t, filesIn({ "gemini/GEMINI.md": "@tisty-rules.md\n" }));
    await askedToOpen("bring");
    assert.deepEqual(await ticks(frame), []);
    assert.equal(called(mine, "files.list").length, 4);
  });

  it("says they could not be looked for", async (t) => {
    const { mine, frame, press } = await folderPage(t, { ...held, "files.list": no });
    await press("Look again");
    assert.equal(called(mine, "files.list")[0]?.refused, "denied");
    await says(frame, "Your agents’ files could not be looked for.");
    assert.equal(await frame.locator("dialog [role=alert]").count(), 1);
  });

  it("offers what the others hold when one of them cannot be read", async (t) => {
    const list = held["files.list"] as (asked: FilesListArgs) => never;
    const answers: Answers = {
      ...held,
      "files.list": (asked) => ("file" in asked.of && asked.of.file === "skills" ? refuses("failed")() : list(asked)),
    };
    const { frame, askedToOpen } = await folderPage(t, answers);
    await askedToOpen("bring");
    const names = (await ticks(frame)).join();
    assert.match(names, /CLAUDE\.md/);
    assert.doesNotMatch(names, /tidy/);
  });

  it("says nothing of a folder that is not there", async (t) => {
    const answers = { ...held, "files.list": refuses("missing") };
    const { frame, press } = await folderPage(t, answers);
    await press("Look again");
    await says(frame, "Every agent file on this computer is already in Agents.");
  });
});

describe("the folders to look in", () => {
  const asks = (...names: readonly string[]) => [
    { kind: "folder", uses: ["read"], suggest: SYNCED_PLACES.filter(({ place }) => names.includes(place)) },
  ];

  it("are asked for before the window opens, when none may be read", async (t) => {
    const { mine, frame, press } = await folderPage(t, {
      ...gave("claude", "codex"),
      "places.ask": { answer: "done", items: [readable("claude")] },
    });
    await press("Look again");
    assert.deepEqual(sent(mine, "places.ask"), asks("claude", "codex"));
    assert.equal(await frame.locator("dialog[open]").count(), 1);
  });

  it("are left alone on a no", async (t) => {
    const { mine, frame, press } = await folderPage(t, gave("claude"));
    await press("Look again");
    assert.equal(called(mine, "places.ask").length, 1);
    assert.equal(await frame.locator("dialog[open]").count(), 0);
  });

  it("can be more from the window", async (t) => {
    const answers = { ...held, "places.list": { items: [readable("claude"), given("gemini")], next: null } };
    const { mine, press } = await folderPage(t, answers);
    await press("Look again");
    await press("Look in the folder of another agent");
    assert.deepEqual(sent(mine, "places.ask"), asks("gemini"));
  });

  it("offers no more when each may be read", async (t) => {
    const { frame, press } = await folderPage(t, held);
    await press("Look again");
    assert.equal(await offered(frame, "Look in the folder of another agent"), false);
  });
});

describe("the first time", () => {
  it("has the folders read too, and then offers what they hold", async (t) => {
    let gives = false;
    const { mine, frame, press } = await folderPage(t, {
      ...UNBROUGHT,
      ...held,
      "places.list": () => ({ items: gives ? [readable("claude")] : [], next: null }),
      "places.ask": () => {
        gives = true;
        return { answer: "done" as const, items: [readable("claude")] };
      },
    });
    await press("Bring");
    assert.deepEqual(sent(mine, "places.ask"), [
      { kind: "folder", uses: ["out", "obeyed", "in", "read"], suggest: SYNCED_PLACES },
    ]);
    assert.equal(called(mine, "mirror.set").length, 1);
    assert.deepEqual((await ticks(frame)).map((one) => one[0]), ["x", "-"]);
  });
});
