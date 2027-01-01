import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { AgentDoc, AgentLine, AgentPlace } from "tisty-api";
import { type Answers, refuses } from "../../sdk/simulated.mjs";
import {
  asked,
  becomes,
  button,
  card,
  changed,
  clashOf,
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
import { mirroredOf, runsOf } from "../mirrored.ts";

const PATH = "{home}/.claude/CLAUDE.md";
const OTHER = "{home}/.gemini/GEMINI.md";
const APPROVE = "Approve the change";
const DISCARD = "Discard";
const NOT_YET = "None of this gets into Tisty until you approve it.";
const BACK = "If you discard it, the file goes back to what Tisty has, and a copy is kept.";
const CHANGES = "What changes:";
const CUT = "Only the first 2,000 lines are compared.";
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
const apart: Answers = {
  "history.compare": ({ now }) =>
    runsOf(now.review === clashOf(PATH) ? changed : [{ side: "file", text: "four" }]),
};
const opens = (path: string, suggest: "take" | "leave") => ({
  method: "reviews.open",
  args: { review: clashOf(path), suggest },
});

const texts = (frame: Frame, selector: string) => frame.locator(selector).allTextContents();
const shownLines = (frame: Frame) => texts(frame, ".lines pre span");
const legend = (frame: Frame) => texts(frame, ".lines > div span");
const title = (frame: Frame) => texts(frame, ".notice > .about > span");
const lead = (frame: Frame) => texts(frame, ".change > p");
const paths = (frame: Frame) => texts(frame, ".change .files code");
const offers = async (frame: Frame) => [
  await offered(frame, APPROVE),
  await offered(frame, DISCARD),
];

describe("a file changed outside Tisty", () => {
  it("is told in one box, its lines in sight with no press", async (t) => {
    const { mine, frame } = await card(t, edited());
    assert.deepEqual(sent(mine, "history.compare"), [{ was: { doc: DOC }, now: { review: clashOf(PATH) } }]);
    assert.equal(await count(frame, "section.notice"), 1);
    assert.equal(await count(frame, ".change"), 1);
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
    assert.deepEqual(asked(mine), [opens(PATH, "take")]);
  });

  it("offers only to write a deleted file again, and says why", async (t) => {
    const { frame } = await card(t, { shown: doc({ places: [gone()] }) });
    assert.deepEqual(await title(frame), ["The file was deleted outside Tisty"]);
    await says(frame, "There is no text left to approve.");
    assert.deepEqual(await lead(frame), ["If you discard it, Tisty writes the file again."]);
    assert.deepEqual(await offers(frame), [false, true]);
    assert.equal(await count(frame, ".lines"), 0);
  });

  it("compares an unproven file too, and lets it in", async (t) => {
    const places = [outside({ state: { kind: "unproven" } })];
    const { frame } = await card(t, { shown: doc({ places }), lines: changed });
    assert.deepEqual(await title(frame), ["An earlier Tisty wrote this file"]);
    assert.deepEqual(await shownLines(frame), SHOWN);
    assert.deepEqual(await offers(frame), [true, true]);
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

  it("says when the comparison is cut, and still lets it in", async (t) => {
    const { frame } = await card(t, { ...edited(), more: true });
    await says(frame, CUT);
    assert.deepEqual(await shownLines(frame), SHOWN);
    assert.deepEqual(await offers(frame), [true, true]);
  });

  it("says when only what is covered changed", async (t) => {
    const same = runsOf([{ side: "same", text: "token: ****" }]);
    const answers: Answers = { "history.compare": { ...same, endings: false, veiled: 1 } };
    const { frame } = await card(t, edited(), { answers });
    await says(frame, "a password or a key");
    assert.equal((await text(frame)).includes(ENDINGS), false);
  });

  it("says why it could not be compared, and is still decided in its window", async (t) => {
    const answers = { "history.compare": refuses("missing") };
    const { frame } = await card(t, edited(), { answers });
    await says(frame, "What Tisty says of missing, in the language of the person.");
    assert.equal(await count(frame, ".lines"), 0);
    assert.deepEqual(await offers(frame), [true, true]);
    assert.deepEqual(await lead(frame), [`${NOT_YET} ${BACK}`]);
  });

  it("shows its lines and no button on a locked document", async (t) => {
    const { frame } = await card(t, edited(), { locked: true });
    await says(frame, "This document is locked or in the archive.");
    assert.deepEqual(await shownLines(frame), SHOWN);
    assert.deepEqual(await lead(frame), [CHANGES]);
    assert.deepEqual(await offers(frame), [false, false]);
  });

  it("is decided but not compared without reviews.read", async (t) => {
    const { mine, frame } = await card(t, edited(), { without: ["reviews.read"] });
    await says(frame, "Agents has no permission to compare files.");
    assert.deepEqual(sent(mine, "history.compare"), []);
    assert.equal(await count(frame, ".lines"), 0);
    assert.deepEqual(await offers(frame), [true, true]);
  });

  it("offers no button where no mirror is let out or in", async (t) => {
    const { frame } = await card(t, edited(), { without: ["mirror.out", "mirror.in"] });
    assert.deepEqual(await offers(frame), [false, false]);
  });

  it("says why the window does not open", async (t) => {
    const answers = { "reviews.open": refuses("denied") };
    const { frame, press } = await card(t, edited(), { answers });
    await press(DISCARD);
    assert.ok((await texts(frame, "p[role=alert]")).join().includes("What Tisty says of denied"));
  });

  it("marks neither side where the window may be of another file of the same mirror", async (t) => {
    const shown = doc({ places: [outside(), other()] });
    const [one, two] = mirroredOf(shown);
    // A Tisty that does not tell yet which of its files each review is of.
    const untold = [...one.ends, ...two.ends].map((end) => ({ ...end, review: undefined }));
    const kept = { ...one, ends: untold };
    const answers: Answers = { "mirror.list": { items: [kept], next: null } };
    const { mine, frame, press } = await card(t, { shown }, { answers });
    await says(frame, "one at a time");
    assert.deepEqual(sent(mine, "history.compare"), []);
    await press(DISCARD, 1);
    assert.deepEqual(asked(mine), [{ method: "reviews.open", args: { review: clashOf(PATH) } }]);
  });

  it("presses nothing until it is compared", async (t) => {
    let arrive = () => {};
    const pending = new Promise<ReturnType<typeof runsOf>>((done) => {
      arrive = () => done(runsOf(changed));
    });
    const answers = { "history.compare": () => pending };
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
    assert.equal(await count(frame, ".change .files"), 0);
    const places = [outside(), place({ path: "{home}/b.md" })];
    const two = await card(t, { shown: doc({ places }), lines: changed });
    assert.deepEqual(await paths(two.frame), [onScreen("~/.claude/CLAUDE.md")]);
  });
});

describe("files that changed alike", () => {
  it("are decided once, and approving asks of the first", async (t) => {
    const { mine, frame, press } = await card(t, twice());
    assert.equal(await count(frame, ".change"), 1);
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
    assert.deepEqual(asked(mine), [opens(PATH, "take")]);
  });

  it("are discarded from the first, in one window", async (t) => {
    const { mine, press } = await card(t, twice());
    await press(DISCARD);
    assert.deepEqual(asked(mine), [opens(PATH, "leave")]);
  });
});

describe("files that changed differently", () => {
  it("are told apart, under what both buttons do", async (t) => {
    const { frame } = await card(t, twice(), { answers: apart });
    assert.equal(await count(frame, "section.notice"), 1);
    assert.equal(await count(frame, ".change"), 2);
    assert.deepEqual(await texts(frame, ".change .files"), [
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
    for (const [name, suggest] of [
      [APPROVE, "take"],
      [DISCARD, "leave"],
    ] as const)
      it(`keeps «${name}» of file ${at + 1} to its own path`, async (t) => {
        const { mine, press } = await card(t, twice(), { answers: apart });
        await press(name, at);
        assert.deepEqual(asked(mine), [opens(path, suggest)]);
      });
});
