import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { ReviewCard } from "tisty-api";
import { called, clashOf, count, DOC, doc, hookDoc, offered, says, sent, type World } from "../agents.ts";
import { alerted, answered, no, review, RUNS } from "../answered.ts";

const APPROVE = "Approve the change";
const DISCARD = "Discard";
const AGREE = "Approve this text";

const texts = (frame: Frame, selector: string) => frame.locator(selector).allTextContents();
const title = (frame: Frame) => texts(frame, ".notice > .about > span");
const lead = (frame: Frame) => texts(frame, ".change > p");
const warned = (frame: Frame) => texts(frame, ".notice .amber > p");
const buttons = (frame: Frame) => texts(frame, ".change .actions button");
const lines = (frame: Frame) => texts(frame, ".lines pre span");
const legend = (frame: Frame) => texts(frame, ".lines > div span");

const asks = (over: Partial<ReviewCard> = {}, world: Partial<World> = {}): Partial<World> => ({
  shown: doc({ print: "p-doc" }),
  proposals: [review(over)],
  ...world,
});
const HOOK = { agent: ["claude/hook/guard.ps1", "on-{computer}"], "hook-event": "before-tool", "hook-tools": "shell" };
const overHook = (over: Partial<ReviewCard> = {}) =>
  asks({ fields: HOOK, ...over }, { shown: hookDoc(), held: { fields: HOOK } });

describe("what an assistant proposes", () => {
  it("is told with who, what changes and two buttons", async (t) => {
    const { mine, frame } = await answered(t, asks());
    assert.deepEqual(sent(mine, "reviews.list"), [{ of: { doc: DOC }, kinds: ["change"], fields: true }]);
    assert.deepEqual(sent(mine, "history.compare"), [
      { was: { doc: DOC }, now: { review: "agent-change:1" } },
    ]);
    assert.deepEqual(await title(frame), ["An agent (claude-code) proposes a change"]);
    assert.match((await lead(frame))[0] ?? "", /^Nothing of it reaches your agents' files/);
    assert.deepEqual(await lines(frame), ["  one", "− two", "+ three"]);
    assert.deepEqual(await legend(frame), ["− Approved", "+ Proposed"]);
    assert.deepEqual(await warned(frame), []);
    assert.deepEqual(await buttons(frame), [APPROVE, DISCARD]);
  });

  for (const [name, suggest] of [
    [APPROVE, "take"],
    [DISCARD, "leave"],
  ] as const) {
    it(`opens that very one when «${name}» is pressed, leaning to it`, async (t) => {
      const { mine, press } = await answered(t, asks());
      await press(name);
      assert.deepEqual(sent(mine, "reviews.open"), [
        { review: "agent-change:1", print: "q1", suggest },
      ]);
    });

    it(`says why when «${name}» is denied`, async (t) => {
      const { mine, frame, press } = await answered(t, asks(), { "reviews.open": no });
      await press(name);
      assert.equal(called(mine, "reviews.open")[0]?.refused, "denied");
      await alerted(frame);
      assert.deepEqual(await buttons(frame), [APPROVE, DISCARD]);
    });
  }

  it("says it could not be read, and reads it again", async (t) => {
    let shut = true;
    const { frame, press } = await answered(t, asks(), {
      "reviews.list": () => (shut ? no() : { items: [review()], next: null }),
    });
    await says(frame, "What your agents propose could not be read.");
    await alerted(frame);
    shut = false;
    await press("Try again");
    assert.deepEqual(await buttons(frame), [APPROVE, DISCARD]);
  });

  it("is told among the others that wait there, which are not", async (t) => {
    const plugins = review({ review: "x", by: { kind: "plugin", name: "x" } });
    const { mine, frame, press } = await answered(t, { proposals: [plugins, review()] });
    await press(APPROVE);
    assert.deepEqual(
      sent(mine, "reviews.open").map((one) => (one as { review: string }).review),
      ["agent-change:1"],
    );
    const alone = await answered(t, { proposals: [plugins] });
    assert.deepEqual(await buttons(alone.frame), []);
    assert.equal(await count(frame, "[role=alert]"), 0);
  });

  it("is not asked about in a memory, which the assistant writes by itself", async (t) => {
    const { mine } = await answered(t, { shown: doc({ kind: "memory" }), proposals: [review()] });
    assert.deepEqual(called(mine, "reviews.list"), []);
  });

  it("is told beside the words the person has not approved", async (t) => {
    const { mine, frame, press } = await answered(t, { ...unagreed(), proposals: [review()] });
    assert.equal((await title(frame)).length, 2);
    await press(APPROVE);
    assert.equal(called(mine, "reviews.open").length, 1);
  });

  it("is told of a hook too, and opens in the same way", async (t) => {
    const { mine, press } = await answered(t, overHook());
    await press(APPROVE);
    assert.deepEqual(sent(mine, "reviews.open"), [{ review: "agent-change:1", print: "q1", suggest: "take" }]);
  });

  it("says what Tisty notes of it, as Tisty says it", async (t) => {
    const notes = ["The document changed after this was proposed."];
    const { frame } = await answered(t, asks({ notes, by: { kind: "agent", name: null } }));
    assert.deepEqual(await title(frame), ["An agent proposes a change"]);
    assert.deepEqual(await warned(frame), notes);
  });

  it("is only discarded when it would take the document to another file, and says why", async (t) => {
    const notes = ["The document changed after this was proposed."];
    const moved = asks({ notes, fields: { agent: "codex/rule/style.md" } }, { held: { fields: { agent: "claude/rule/style.md" } } });
    const { frame } = await answered(t, moved);
    const all = (await warned(frame)).join();
    assert.match(all, /agent: line said something else/);
    assert.doesNotMatch(all, /changed after/);
    assert.deepEqual(await buttons(frame), [DISCARD]);
  });

  it("tells of a hook when it would run and the signals its script adds", async (t) => {
    const over = overHook({ fields: { ...HOOK, "hook-tools": "any" }, signs: ["network", "secret"] });
    const { frame } = await answered(t, over);
    assert.match((await warned(frame)).join(), /^claude-code proposes this script/);
    assert.match((await lead(frame))[0] ?? "", /^Approving runs nothing/);
    assert.deepEqual(await legend(frame), ["− Approved", "+ Proposed"]);
    assert.deepEqual(await texts(frame, ".aside pre"), [
      "hook-event: before-tool\nhook-tools: shell",
      "hook-event: before-tool\nhook-tools: any",
    ]);
    assert.deepEqual(await texts(frame, ".aside p.amber:not(.about)"), [
      "Its script reads like it holds a credential.",
    ]);
    assert.ok((await texts(frame, ".aside p")).includes("Its script talks to the network."));
  });

  it("says of a hook's script that someone proposes, not who", async (t) => {
    const { frame } = await answered(t, overHook({ by: { kind: "agent", name: null } }));
    assert.match((await warned(frame)).join(), /^An agent proposes this script/);
  });

  it("says that only so many lines are compared", async (t) => {
    const { frame } = await answered(t, asks(), { "history.compare": { ...RUNS, cut: true } });
    assert.match((await warned(frame)).join(), /Only the first 2,000 lines are compared/);
  });

  it("says why its lines could not be read, and still settles it", async (t) => {
    const { mine, frame } = await answered(t, asks(), { "history.compare": no });
    assert.equal(called(mine, "history.compare")[0]?.refused, "denied");
    await says(frame, "What Tisty says of denied");
    assert.equal(await count(frame, ".lines"), 0);
    assert.deepEqual(await buttons(frame), [APPROVE, DISCARD]);
  });

  for (const [how, more, said, reads] of [
    ["on a locked document", { locked: true }, "This document is locked or in the archive.", 1],
    ["without reviews.read", { without: ["reviews.read"] }, "no permission to show what your agents propose", 0],
  ] as const)
    it(`has no button ${how}`, async (t) => {
      const { mine, frame } = await answered(t, asks(), {}, more);
      await says(frame, said);
      assert.deepEqual(await buttons(frame), []);
      assert.equal(called(mine, "history.compare").length > 0, reads > 0);
    });
});

const unagreed = (approved: "kept" | "never" | "elsewhere" = "kept") => ({
  shown: doc({ here: "not-agreed", print: "p-doc", agreeing: { hand: "agent", approved } }),
});
const FILE = { place: "claude", file: "CLAUDE.md" };

describe("words the person has not approved", () => {
  it("are compared with the last approved, with one button", async (t) => {
    const { mine, frame, press } = await answered(t, unagreed());
    assert.deepEqual(await title(frame), [
      "Its text does not have your approval yet, so it reaches no agent until you approve it.",
    ]);
    assert.deepEqual(await lead(frame), ["Written by an agent."]);
    assert.deepEqual(await warned(frame), []);
    assert.deepEqual(await legend(frame), ["− Approved", "+ Now"]);
    assert.deepEqual(await buttons(frame), [AGREE]);
    assert.deepEqual(sent(mine, "history.compare"), [{ was: FILE, now: { doc: DOC } }]);
    await press(AGREE);
    assert.deepEqual(sent(mine, "reviews.open"), [{ review: clashOf("{home}/.claude/CLAUDE.md") }]);
  });

  for (const [approved, said] of [
    ["never", /^Never approved/],
    ["elsewhere", /^The words last approved are not kept/],
  ] as const)
    it(`says to read it all when approved is ${approved}`, async (t) => {
      const { mine, frame } = await answered(t, unagreed(approved));
      assert.match((await warned(frame))[0] ?? "", said);
      assert.deepEqual(called(mine, "history.compare"), []);
      assert.deepEqual(await buttons(frame), [AGREE]);
    });

  it("says why when approving is denied", async (t) => {
    const { frame, press } = await answered(t, unagreed(), { "reviews.open": no });
    await press(AGREE);
    await alerted(frame);
  });

  it("says why its lines could not be read, and is still approved", async (t) => {
    const { mine, frame, press } = await answered(t, unagreed(), { "history.compare": no });
    await says(frame, "What Tisty says of denied");
    await press(AGREE);
    assert.equal(called(mine, "reviews.open").length, 1);
  });

  it("are not compared without mirror.in, which it says", async (t) => {
    const { mine, frame } = await answered(t, unagreed(), {}, { without: ["mirror.in"] });
    await says(frame, "no permission to compare");
    assert.deepEqual(called(mine, "history.compare"), []);
    assert.deepEqual(await buttons(frame), [AGREE]);
  });

  it("have no button in a hook, which no mirror keeps yet", async (t) => {
    const shown = hookDoc({ here: "not-agreed", agreeing: { hand: "agent", approved: "kept" } });
    const { frame } = await answered(t, { shown });
    assert.equal(await offered(frame, AGREE), false);
  });

  it("has no button on a locked document", async (t) => {
    const { frame } = await answered(t, unagreed(), {}, { locked: true });
    assert.equal(await offered(frame, AGREE), false);
  });
});
