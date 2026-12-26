import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { AgentDoc, AgentLine, AgentPlace } from "tisty-api";
import { refuses } from "../../sdk/simulated.mjs";
import {
  asked,
  becomes,
  button,
  called,
  card,
  changed,
  count,
  DOC,
  doc,
  offered,
  onScreen,
  outside,
  place,
  says,
  sent,
  text,
} from "../agents.ts";

const PATH = "{home}/.claude/CLAUDE.md";
const OTHER = "{home}/.gemini/GEMINI.md";
const APPROVE = "Approve the change";
const DISCARD = "Discard";
const NOT_YET = "None of this gets into Tisty until you approve it.";
const BACK = "If you discard it, the file goes back to what Tisty has, and a copy is kept.";
const CHANGES = "What changes:";
const CUT = "Only the first 2,000 lines are compared.";
const LONG = "too long to show every line";
const ENDINGS = "The lines say the same: only the line endings change.";
const SHOWN = ["  one", "− two", "+ three"];

const other = (over: Partial<AgentPlace> = {}) =>
  outside({ name: "Gemini", path: OTHER, ...over });
const both = (shared = 1) => outside({ state: { kind: "both" }, shared });
const gone = () => outside({ state: { kind: "outside", mine: true, gone: true } });
const edited = (over: Partial<AgentDoc> = {}) => ({
  shown: doc({ places: [outside()], ...over }),
  lines: changed,
});
const twice = () => ({ shown: doc({ places: [outside(), other()] }), lines: changed });
const apart = {
  "agents.getDiff": ({ path }: { path: string }) => ({
    items: path === PATH ? [...changed] : [{ side: "file" as const, text: "four" }],
    more: false,
  }),
};

const texts = (frame: Frame, selector: string) => frame.locator(selector).allTextContents();
const shownLines = (frame: Frame) => texts(frame, ".lines pre span");
const legend = (frame: Frame) => texts(frame, ".lines > div span");
const title = (frame: Frame) => texts(frame, ".notice > .about > span");
const lead = (frame: Frame) => texts(frame, ".version > p");
const paths = (frame: Frame) => texts(frame, ".version .where code");
const offers = async (frame: Frame) => [
  await offered(frame, APPROVE),
  await offered(frame, DISCARD),
];

describe("a file changed outside Tisty", () => {
  it("is told in one box, its lines in sight with no press", async (t) => {
    const { mine, frame } = await card(t, edited());
    assert.deepEqual(sent(mine, "agents.getDiff"), [{ id: DOC, path: PATH }]);
    assert.equal(await count(frame, "section.notice"), 1);
    assert.equal(await count(frame, ".version"), 1);
    assert.equal(await frame.locator(".lines pre").isVisible(), true);
    assert.deepEqual(await shownLines(frame), SHOWN);
    assert.deepEqual(await legend(frame), ["− In Tisty", "+ In the file"]);
    assert.deepEqual(await title(frame), ["The file changed outside Tisty"]);
    assert.deepEqual(await texts(frame, ".notice time"), [""]);
    assert.deepEqual(await lead(frame), [`${NOT_YET} ${BACK} ${CHANGES}`]);
    assert.deepEqual(await offers(frame), [true, true]);
    assert.equal((await text(frame)).includes("{home}"), false);
  });

  it("says when it changed, where that is known", async (t) => {
    const places = [outside({ changedAt: "2026-06-10T09:00:00Z" })];
    const { frame } = await card(t, { shown: doc({ places }), lines: changed });
    const [when] = await texts(frame, ".notice time");
    assert.match(when ?? "", /^· .*\d{1,2}:\d{2}/);
  });

  it("says who wrote this document when both sides changed", async (t) => {
    const wrote = { hand: "agent", via: "Codex", at: null } as const;
    const over = { shown: doc({ places: [both()], wrote }), lines: changed };
    const { mine, frame, press } = await card(t, over);
    assert.deepEqual(await title(frame), ["The file and this document both changed"]);
    await says(frame, "In Tisty: last written by Codex");
    assert.deepEqual(await lead(frame), [
      `If you approve it, this document says what the file says, and what it says now stays in its history. ${BACK} ${CHANGES}`,
    ]);
    assert.deepEqual(await offers(frame), [true, true]);
    await press(APPROVE);
    assert.deepEqual(asked(mine), [
      { method: "agents.keep", args: { id: DOC, path: PATH, keep: "file" } },
    ]);
  });

  it("offers only to write a deleted file again, and says why", async (t) => {
    const { frame } = await card(t, { shown: doc({ places: [gone()] }) });
    assert.deepEqual(await title(frame), ["The file was deleted outside Tisty"]);
    await says(frame, "There is no text left to approve.");
    assert.deepEqual(await lead(frame), ["If you discard it, Tisty writes the file again."]);
    assert.deepEqual(await offers(frame), [false, true]);
    assert.equal(await count(frame, ".lines"), 0);
  });

  it("shows what an unproven file says, with nothing to compare it with", async (t) => {
    const places = [outside({ state: { kind: "unproven" } })];
    const copy = { body: { text: "first\r\nsecond\n", cut: false } };
    const { mine, frame } = await card(
      t,
      { shown: doc({ places }) },
      { answers: { "agents.getCopy": copy } },
    );
    assert.deepEqual(sent(mine, "agents.getCopy"), [{ id: DOC, path: PATH }]);
    assert.deepEqual(sent(mine, "agents.getDiff"), []);
    assert.deepEqual(await title(frame), ["An earlier Tisty wrote this file"]);
    assert.deepEqual(await shownLines(frame), ["  first", "  second"]);
    assert.deepEqual(await legend(frame), ["In the file"]);
    await says(frame, "it can't be compared or approved.");
    assert.deepEqual(await lead(frame), [`${BACK} What it says now:`]);
    assert.deepEqual(await offers(frame), [false, true]);
    assert.equal((await text(frame)).includes(ENDINGS), false);
  });

  it("never discards a memory, and says why", async (t) => {
    const { frame } = await card(t, edited({ kind: "memory" }));
    await says(frame, "so it can't be discarded from here.");
    assert.deepEqual(await offers(frame), [true, false]);
  });

  for (const [how, one] of [
    ["both sides changed", both(2)],
    [
      "it holds what is not this document's",
      outside({ state: { kind: "outside", mine: false, gone: false }, shared: 2 }),
    ],
  ] as const)
    it(`only discards a file of several documents when ${how}`, async (t) => {
      const { frame } = await card(t, { shown: doc({ places: [one] }), lines: changed });
      await says(frame, "This file holds several documents");
      assert.deepEqual(await offers(frame), [false, true]);
    });

  for (const [how, over] of [
    ["goes to every assistant", { level: "global", places: [outside()] }],
    [
      "is written in two places",
      { level: "claude", places: [outside(), place({ path: "{home}/b.md" })] },
    ],
  ] as const)
    it(`does not approve a long file when its document ${how}`, async (t) => {
      const shown = doc({ level: over.level, places: [...over.places] });
      const { frame } = await card(t, { shown, lines: changed, more: true });
      await says(frame, LONG);
      await says(frame, CUT);
      assert.deepEqual(await shownLines(frame), SHOWN);
      assert.deepEqual(await offers(frame), [false, true]);
    });

  it("approves a long file when its document is written in one place only", async (t) => {
    const shown = doc({ level: "claude", places: [outside()] });
    const { mine, frame, press } = await card(t, { shown, lines: changed, more: true });
    await says(frame, CUT);
    assert.ok(!(await text(frame)).includes(LONG));
    await press(APPROVE);
    assert.deepEqual(asked(mine), [
      { method: "agents.keep", args: { id: DOC, path: PATH, keep: "file" } },
    ]);
  });

  it("says only that the comparison is cut where nothing could be approved", async (t) => {
    const { frame } = await card(t, {
      shown: doc({ places: [both(2)] }),
      lines: changed,
      more: true,
    });
    await says(frame, CUT);
    assert.ok(!(await text(frame)).includes(LONG));
  });

  it("does not approve what may hold a secret, and still discards it", async (t) => {
    const answers = { "agents.getDiff": refuses("unfit", { cause: "secret" }) };
    const { mine, frame, press } = await card(t, edited(), { answers });
    await says(frame, "It may hold a secret");
    assert.equal(await count(frame, ".lines"), 0);
    assert.deepEqual(await offers(frame), [false, true]);
    await press(DISCARD);
    assert.equal(asked(mine)[0]?.args.keep, "tisty");
  });

  it("says why it could not be compared, and can still be approved", async (t) => {
    const answers = { "agents.getDiff": refuses("missing") };
    const { frame } = await card(t, edited(), { answers });
    await says(frame, "What Tisty says of missing, in the language of the person.");
    assert.equal(await count(frame, ".lines"), 0);
    assert.deepEqual(await offers(frame), [true, true]);
    assert.equal(await button(frame, APPROVE).isDisabled(), false);
  });

  it("shows its lines and no button on a locked document", async (t) => {
    const { frame } = await card(t, edited(), { locked: true });
    await says(frame, "This document is locked or in the archive.");
    assert.deepEqual(await shownLines(frame), SHOWN);
    assert.deepEqual(await lead(frame), [CHANGES]);
    assert.deepEqual(await offers(frame), [false, false]);
  });

  it("compares nothing and offers no button without agents.resolve", async (t) => {
    const { mine, frame } = await card(t, edited(), { without: ["agents.resolve"] });
    await says(frame, "Agents has no permission to compare files or to decide.");
    assert.deepEqual(sent(mine, "agents.getDiff"), []);
    assert.equal(await count(frame, ".lines"), 0);
    assert.deepEqual(await offers(frame), [false, false]);
  });

  it("presses nothing until it is compared", async (t) => {
    let arrive = () => {};
    const pending = new Promise<{ items: AgentLine[]; more: boolean }>((done) => {
      arrive = () => done({ items: [...changed], more: false });
    });
    const answers = { "agents.getDiff": () => pending };
    const { frame } = await card(t, edited(), { answers });
    const disabled = () =>
      Promise.all([APPROVE, DISCARD].map((name) => button(frame, name).isDisabled()));
    assert.deepEqual(await disabled(), [true, true]);
    assert.equal(await count(frame, ".lines"), 0);
    arrive();
    await becomes(disabled, [false, false]);
    assert.deepEqual(await shownLines(frame), SHOWN);
  });

  it("says when only the line endings differ", async (t) => {
    const lines: AgentLine[] = [{ side: "same", text: "one" }];
    const { frame } = await card(t, { shown: doc({ places: [outside()] }), lines });
    await says(frame, ENDINGS);
  });

  it("says which other copies approving reaches, and which wait", async (t) => {
    const synced = place({ name: "Codex", path: "{home}/c.md" });
    const shown = doc({ places: [outside(), synced, other({ name: "Copilot" })] });
    const { frame } = await card(t, { shown }, { answers: apart });
    await says(frame, "When you approve it, Tisty writes it to these too: Codex.");
    await says(frame, "Copilot also changed outside: it stays as it is until you choose.");
  });

  it("names the file only when its document is in more than one place", async (t) => {
    const { frame } = await card(t, edited());
    assert.equal(await count(frame, ".version .where"), 0);
    const places = [outside(), place({ path: "{home}/b.md" })];
    const two = await card(t, { shown: doc({ places }), lines: changed });
    assert.deepEqual(await paths(two.frame), [onScreen("~/.claude/CLAUDE.md")]);
  });
});

describe("files that changed alike", () => {
  it("are decided once, and approving asks of the first", async (t) => {
    const { mine, frame, press } = await card(t, twice());
    assert.equal(await count(frame, ".version"), 1);
    assert.deepEqual(await title(frame), ["2 files changed outside Tisty"]);
    assert.deepEqual(await paths(frame), [
      onScreen("~/.claude/CLAUDE.md"),
      onScreen("~/.gemini/GEMINI.md"),
    ]);
    assert.deepEqual(await lead(frame), [
      `${NOT_YET} If you discard it, the files go back to what Tisty has, and a copy of each is kept. Tisty asks you about each file. ${CHANGES}`,
    ]);
    assert.equal((await text(frame)).includes("also changed outside"), false);
    await press(APPROVE);
    assert.deepEqual(asked(mine), [
      { method: "agents.keep", args: { id: DOC, path: PATH, keep: "file" } },
    ]);
  });

  const discards = (path: string) => ({
    method: "agents.keep",
    args: { id: DOC, path, keep: "tisty" },
  });

  it("are discarded one after another", async (t) => {
    const { mine, press } = await card(t, twice());
    await press(DISCARD);
    assert.deepEqual(asked(mine), [discards(PATH), discards(OTHER)]);
  });

  it("are asked no more once one is declined", async (t) => {
    const { mine, press } = await card(t, { ...twice(), answer: "declined" });
    await press(DISCARD);
    assert.deepEqual(asked(mine), [discards(PATH)]);
  });

  for (const [which, refused, asks, reads] of [
    ["first", PATH, [PATH], 0],
    ["second", OTHER, [PATH, OTHER], 1],
  ] as const)
    it(`says why when the ${which} is refused, reading again only what was done`, async (t) => {
      const answers = {
        "agents.keep": ({ path }: { path: string }) =>
          path === refused ? refuses("failed")() : { answer: "done" as const },
      };
      const { mine, frame, press } = await card(t, twice(), { answers });
      const before = called(mine, "agents.get").length;
      await press(DISCARD);
      assert.deepEqual(asked(mine), asks.map(discards));
      assert.equal(called(mine, "agents.get").length, before + reads);
      const alerts = await texts(frame, "p[role=alert]");
      assert.ok(alerts.join().includes("What Tisty says of failed"), alerts.join());
    });
});

describe("files that changed differently", () => {
  it("are told apart, under what both buttons do", async (t) => {
    const { frame } = await card(t, twice(), { answers: apart });
    assert.equal(await count(frame, "section.notice"), 1);
    assert.equal(await count(frame, ".version"), 2);
    assert.deepEqual(await texts(frame, ".version .where"), [
      onScreen("~/.claude/CLAUDE.md"),
      onScreen("~/.gemini/GEMINI.md"),
    ]);
    assert.deepEqual(await texts(frame, ".notice > p:not(.about)"), [
      `${NOT_YET} ${BACK} ${CHANGES}`,
    ]);
    assert.deepEqual(await lead(frame), []);
    assert.equal(await button(frame, APPROVE).count(), 2);
    assert.equal(await button(frame, DISCARD).count(), 2);
  });

  for (const [at, path] of [PATH, OTHER].entries())
    for (const [name, keep] of [
      [APPROVE, "file"],
      [DISCARD, "tisty"],
    ] as const)
      it(`keeps «${name}» of file ${at + 1} to its own path`, async (t) => {
        const { mine, press } = await card(t, twice(), { answers: apart });
        await press(name, at);
        assert.deepEqual(asked(mine), [{ method: "agents.keep", args: { id: DOC, path, keep } }]);
      });
});
