import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { AgentDoc, AgentWords, MeterSignal, ReviewCard } from "tisty-api";
import { called, count, DOC, doc, hookDoc, offered, says, sent } from "../agents.ts";
import { alerted, answered, no, proposed, waiting } from "../answered.ts";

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

const asks = (over: Parameters<typeof proposed>[0] = {}, shown: Partial<AgentDoc> = {}) => ({
  shown: doc({ print: "p-doc", proposal: proposed(over), ...shown }),
});
const changes = (proposal: AgentWords | null, unagreed: AgentWords | null = null) => ({
  "agents.getChanges": { proposal, unagreed },
});

describe("what an assistant proposes", () => {
  it("is told with who, what changes and two buttons", async (t) => {
    const { mine, frame } = await answered(t, asks());
    assert.deepEqual(sent(mine, "agents.getChanges"), [{ id: DOC }]);
    assert.deepEqual(await title(frame), ["An agent (claude-code) proposes a change"]);
    assert.match((await lead(frame))[0] ?? "", /^Nothing of it reaches your agents' files/);
    assert.deepEqual(await lines(frame), ["  one", "− two", "+ three"]);
    assert.deepEqual(await legend(frame), ["− Approved", "+ Proposed"]);
    assert.deepEqual(await warned(frame), []);
    assert.deepEqual(await buttons(frame), [APPROVE, DISCARD]);
  });

  for (const [name, leaning] of [
    [APPROVE, "approve"],
    [DISCARD, "discard"],
  ] as const) {
    it(`sends the print of the proposal when «${name}» is pressed`, async (t) => {
      const { mine, press } = await answered(t, asks());
      await press(name);
      assert.deepEqual(sent(mine, "agents.resolveChange"), [
        { id: DOC, kind: "proposal", print: "q1", leaning },
      ]);
    });

    it(`says why when «${name}» is denied`, async (t) => {
      const { mine, frame, press } = await answered(t, asks(), { "agents.resolveChange": no });
      await press(name);
      assert.equal(called(mine, "agents.resolveChange")[0]?.refused, "denied");
      await alerted(frame);
      assert.deepEqual(await buttons(frame), [APPROVE, DISCARD]);
    });
  }

  describe("over a rule or a skill, once Tisty names it among what waits", () => {
    const review = (over: Partial<ReviewCard> = {}): ReviewCard => ({
      review: "agent-change:1",
      kind: "change",
  docKind: "doc",
      by: { kind: "agent", name: "claude-code" },
      at: "2026-06-10T09:00:00Z",
      of: { doc: DOC },
      print: "q1",
      said: "Style",
      title: null,
      why: null,
      notes: [],
      mine: false,
      ...over,
    });
    const listing = (...items: ReviewCard[]) => ({
      "reviews.list": { items, next: null },
      "reviews.open": { answer: "done" as const, things: [] },
    });

    for (const [name, suggest] of [
      [APPROVE, "take"],
      [DISCARD, "leave"],
    ] as const)
      it(`opens that very one, leaning to «${name}»`, async (t) => {
        const { mine, press } = await answered(t, asks(), listing(review()));
        assert.deepEqual(sent(mine, "reviews.list"), [{ of: { doc: DOC }, kinds: ["change"] }]);
        await press(name);
        assert.deepEqual(sent(mine, "reviews.open"), [
          { review: "agent-change:1", print: "q1", suggest },
        ]);
        assert.deepEqual(sent(mine, "agents.resolveChange"), []);
      });

    const runs = {
      cut: false,
      endings: false,
      veiled: 0,
      next: null,
      items: [
        { change: "same" as const, text: "one\n", was: 1, now: 1 },
        { change: "removed" as const, text: "two", was: 3, now: null },
        { change: "added" as const, text: "three\nfour", was: null, now: 3 },
      ],
    };
    const compared = (over: Partial<typeof runs> = {}) => ({
      ...listing(review()),
      "history.compare": { ...runs, ...over },
    });

    it("is told with the lines that change from what the document says now", async (t) => {
      const { mine, frame } = await answered(t, asks(), compared());
      assert.deepEqual(sent(mine, "history.compare"), [
        { was: { doc: DOC }, now: { review: "agent-change:1" } },
      ]);
      assert.deepEqual(await lines(frame), ["  one", "  ", "− two", "+ three", "+ four"]);
      assert.deepEqual(await warned(frame), []);
      assert.deepEqual(sent(mine, "agents.getChanges"), []);
    });

    it("says that there are more lines than fit", async (t) => {
      const { frame } = await answered(t, asks(), compared({ cut: true }));
      assert.equal((await warned(frame)).length, 1);
    });

    it("is told in the words of before where Tisty does not compare it", async (t) => {
      const { mine, frame } = await answered(t, asks(), { ...compared(), "history.compare": no });
      assert.equal(called(mine, "history.compare")[0]?.refused, "denied");
      assert.deepEqual(sent(mine, "agents.getChanges"), [{ id: DOC }]);
      assert.deepEqual(await lines(frame), ["  one", "− two", "+ three"]);
    });

    it("asks as before for the words the person has not approved, which wait beside it", async (t) => {
      const { mine } = await answered(t, asks({}, { here: "not-agreed" }), compared());
      assert.deepEqual(sent(mine, "history.compare"), []);
      assert.deepEqual(sent(mine, "agents.getChanges"), [{ id: DOC }]);
    });

    it("says why when it cannot be opened", async (t) => {
      const { mine, frame, press } = await answered(t, asks(), { ...listing(review()), "reviews.open": no });
      await press(APPROVE);
      assert.equal(called(mine, "reviews.open")[0]?.refused, "denied");
      await alerted(frame);
    });

    for (const [how, answers, more] of [
      ["only others wait there", listing(review({ print: "q0" }), review({ by: { kind: "plugin", name: "x" } })), {}],
      ["what waits is denied", { "reviews.list": no }, {}],
      ["reviews.read was taken away", listing(review()), { without: ["reviews.read"] }],
    ] as const)
      it(`goes on as before when ${how}`, async (t) => {
        const { mine, press } = await answered(t, asks(), answers, more);
        await press(APPROVE);
        assert.deepEqual(sent(mine, "reviews.open"), []);
        assert.equal(called(mine, "agents.resolveChange").length, 1);
      });

    it("goes on as before with a hook, whose new words are registered again", async (t) => {
      const shown = hookDoc({ print: "p-doc", proposal: proposed({ against: "registered" }) });
      const { mine, press } = await answered(t, { shown }, listing(review()));
      await press(APPROVE);
      assert.deepEqual(sent(mine, "reviews.list"), []);
      assert.equal(called(mine, "agents.resolveChange").length, 1);
    });
  });

  it("says it was proposed over an earlier version", async (t) => {
    const { frame } = await answered(t, asks({ stale: true, via: null }));
    assert.deepEqual(await title(frame), ["An agent proposes a change"]);
    assert.match((await warned(frame)).join(), /proposed over an earlier version/);
  });

  for (const [unfit, said] of [
    ["unfit", /no longer fits the document/],
    ["retargeted", /agent: line said something else/],
  ] as const)
    it(`only discards one that is ${unfit}, and says why`, async (t) => {
      const { frame } = await answered(t, asks({ unfit, stale: true }));
      const all = (await warned(frame)).join();
      assert.match(all, said);
      assert.doesNotMatch(all, /earlier version/);
      assert.deepEqual(await buttons(frame), [DISCARD]);
    });

  it("tells of a hook when it would run and the signals its script adds", async (t) => {
    const retimed = { from: "hook-tools: shell", to: "hook-tools: any" };
    const signals: readonly MeterSignal[] = [
      { kind: "network", level: "medium" },
      { kind: "secret", level: "high" },
    ];
    const over = { shown: hookDoc({ proposal: proposed({ against: "registered", retimed }) }) };
    const { frame } = await answered(t, over, changes(waiting({ against: "registered", signals })));
    assert.match((await warned(frame)).join(), /^claude-code proposes this script/);
    assert.match((await lead(frame))[0] ?? "", /^Approving runs nothing/);
    assert.deepEqual(await legend(frame), ["− Registered here", "+ Proposed"]);
    assert.deepEqual(await texts(frame, ".aside pre"), [retimed.from, retimed.to]);
    assert.deepEqual(await texts(frame, ".aside p.amber:not(.about)"), [
      "Its script reads like it holds a credential.",
    ]);
    assert.ok((await texts(frame, ".aside p")).includes("Its script talks to the network."));
  });

  it("says of a hook's script that someone proposes, not who", async (t) => {
    const over = { shown: hookDoc({ proposal: proposed({ against: "approved", via: null }) }) };
    const { frame } = await answered(t, over);
    assert.match((await warned(frame)).join(), /^An agent proposes this script/);
    assert.deepEqual(await legend(frame), ["− Approved", "+ Proposed"]);
  });

  it("says that only so many lines are compared", async (t) => {
    const { frame } = await answered(t, asks(), changes(waiting({ more: true })));
    assert.match((await warned(frame)).join(), /Only the first 2,000 lines are compared/);
  });

  it("says why its lines could not be read, and still settles it", async (t) => {
    const { mine, frame } = await answered(t, asks(), { "agents.getChanges": no });
    assert.equal(called(mine, "agents.getChanges")[0]?.refused, "denied");
    await says(frame, "What Tisty says of denied");
    assert.equal(await count(frame, ".lines"), 0);
    assert.deepEqual(await buttons(frame), [APPROVE, DISCARD]);
  });

  for (const [how, more, said, reads] of [
    ["on a locked document", { locked: true }, "This document is locked or in the archive.", 1],
    ["without agents.resolve", { without: ["agents.resolve"] }, "no permission to compare", 0],
  ] as const)
    it(`has no button ${how}`, async (t) => {
      const { mine, frame } = await answered(t, asks(), {}, more);
      await says(frame, said);
      assert.deepEqual(await buttons(frame), []);
      assert.equal(called(mine, "agents.getChanges").length > 0, reads > 0);
    });
});

const unagreed = (approved: "kept" | "never" | "elsewhere" = "kept") => ({
  shown: doc({ here: "not-agreed", print: "p-doc", agreeing: { hand: "agent", approved } }),
});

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
    await press(AGREE);
    assert.deepEqual(sent(mine, "agents.resolveChange"), [
      { id: DOC, kind: "unagreed", print: "u1", leaning: "approve" },
    ]);
  });

  for (const [approved, said] of [
    ["never", /^Never approved/],
    ["elsewhere", /^The words last approved are not kept/],
  ] as const)
    it(`says to read it all when approved is ${approved}`, async (t) => {
      const { frame } = await answered(t, unagreed(approved));
      assert.match((await warned(frame))[0] ?? "", said);
    });

  it("says why when approving is denied", async (t) => {
    const { frame, press } = await answered(t, unagreed(), { "agents.resolveChange": no });
    await press(AGREE);
    await alerted(frame);
  });

  it("goes by the print of the document when the lines could not be read", async (t) => {
    const { mine, press } = await answered(t, unagreed(), { "agents.getChanges": no });
    await press(AGREE);
    assert.deepEqual(sent(mine, "agents.resolveChange"), [
      { id: DOC, kind: "unagreed", print: "p-doc", leaning: "approve" },
    ]);
  });

  it("has no button on a locked document", async (t) => {
    const { frame } = await answered(t, unagreed(), {}, { locked: true });
    assert.equal(await offered(frame, AGREE), false);
  });
});
