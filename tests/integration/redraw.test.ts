import assert from "node:assert/strict";
import { describe, it, type TestContext } from "node:test";
import type { Frame } from "playwright-core";
import { lookIn } from "../../sdk/simulated.mjs";
import { hookWorld, registeredWorld } from "../hooked.ts";
import { es } from "../../src/words/es.ts";
import type { Shown } from "../shown.ts";
import {
  asked,
  becomes,
  button,
  card,
  changed,
  count,
  DOC,
  doc,
  eventually,
  factOf,
  focused,
  hookDoc,
  offered,
  onScreen,
  outside,
  place,
  radio,
  sent,
  settled,
  skillDoc,
} from "../agents.ts";
import { mirroredOf } from "../mirrored.ts";

const TIMES = 3;
const DOWN = 120;
const MOST_TABS = 40;
const OTHER = "2026-01-02-other.md";
const LONG = "a line of the kept copy\n".repeat(200).trimEnd();
const MANY_LINES = Array.from({ length: 200 }, () => ({
  side: "file" as const,
  text: "a line of the file",
}));

type Card = Awaited<ReturnType<typeof card>>;

/** Tells the card again, with something new to say so that it is seen to have drawn it. */
async function toldAgain(
  { mine, frame, world, tell }: Card,
  shown: (over: Partial<Shown>) => Shown,
  language = "en",
) {
  for (let time = 1; time <= TIMES; time += 1) {
    const marker = `Told ${time} in ${world.answer} ${mine.calls.length}`;
    world.shown = shown({});
    world.body = `---\nagent: x\n---\n---\nmarker: ${marker}\n---\nUse tabs\n`;
    await mine.ask(frame, "look.changed", lookIn(language));
    await tell();
    await becomes(() => factOf(frame, "marker"), marker);
  }
}

const inside = (frame: Frame) => frame.locator("body").click({ position: { x: 1, y: 1 } });
async function tabTo(frame: Frame, name: string) {
  await inside(frame);
  for (let tabs = 0; tabs < MOST_TABS; tabs += 1) {
    await frame.page().keyboard.press("Tab");
    if ((await focused(frame)) === name) return;
  }
  assert.fail(`Tab never reaches ${name}`);
}

const chosen = (frame: Frame) =>
  frame.evaluate(() => {
    const held = document.activeElement;
    return held instanceof HTMLInputElement && held.checked
      ? (held.closest("label")?.textContent ?? "")
      : "";
  });
const plan = (frame: Frame) => frame.locator(".plan code").allTextContents();

const [CLAUDES, SHARED] = [[".claude", ".agents"], [".agents", ".claude"]].map((all) =>
  all.map((one) => onScreen(`~/${one}/skills/tidy`)),
);

async function changing(t: TestContext) {
  const one = await card(t, { shown: skillDoc() });
  await tabTo(one.frame, "Change");
  await one.frame.page().keyboard.press("Enter");
  await one.frame.page().keyboard.press("Tab");
  await one.frame.page().keyboard.press("ArrowDown");
  await becomes(() => plan(one.frame), CLAUDES);
  return one;
}

describe("told again while the person is in it", () => {
  it("keeps the focus on the choice taken with the arrows, and goes on from there", async (t) => {
    const one = await changing(t);
    const { frame } = one;
    await toldAgain(one, skillDoc);
    assert.match(await chosen(frame), /^Only Claude Code/);
    assert.deepEqual(await plan(frame), CLAUDES);
    await frame.page().keyboard.press("ArrowDown");
    assert.match(await chosen(frame), /^Only the shared folder/);
    await becomes(() => plan(frame), SHARED);
    await toldAgain(one, skillDoc);
    assert.match(await chosen(frame), /^Only the shared folder/);
  });

  it("goes on in the other language with the same choice", async (t) => {
    const one = await changing(t);
    const { frame } = one;
    await toldAgain(one, skillDoc, "es");
    assert.ok((await chosen(frame)).startsWith(es.skillWhomClaude), await chosen(frame));
    assert.equal(await radio(frame, es.skillWhomClaude).isChecked(), true);
    assert.equal(await button(frame, es.skillSave).isDisabled(), false);
    assert.deepEqual(await plan(frame), CLAUDES);
  });

  it("keeps the focus on a link, and Enter still works", async (t) => {
    const one = await card(t, { shown: skillDoc() });
    await tabTo(one.frame, "Change");
    await toldAgain(one, skillDoc);
    assert.equal(await focused(one.frame), "Change");
    await one.frame.page().keyboard.press("Enter");
    await becomes(() => offered(one.frame, "Save"), true);
  });

  it("keeps the focus on a button, and Enter still works", async (t) => {
    const shown = (over: Partial<Shown> = {}) => doc({ places: [outside()], ...over });
    const one = await card(t, { shown: shown(), lines: changed });
    await tabTo(one.frame, "Discard");
    await toldAgain(one, shown);
    assert.equal(await focused(one.frame), "Discard");
    await one.frame.page().keyboard.press("Enter");
    await becomes(() => asked(one.mine).map(({ args }) => args.suggest), ["leave"]);
  });

  it("leaves a kept copy where it was scrolled to, and what is selected in it", async (t) => {
    const copies = [{ copy: 1, bytes: 10, pinned: false, savedAt: null }];
    const shown = (over: Partial<Shown> = {}) => doc({ places: [place({ copies })], ...over });
    const one = await card(
      t,
      { shown: shown() },
      { answers: { "history.get": ({ of }) => ({ of, text: LONG, print: "p", veiled: 0, next: null }) } },
    );
    const { frame, press } = one;
    await press("See");
    await frame.locator("li").getByRole("button", { name: "See", exact: true }).click();
    const kept = frame.locator("li pre");
    await kept.evaluate((pre, down) => {
      pre.scrollTop = down;
      getSelection()?.selectAllChildren(pre);
    }, DOWN);
    const left = () =>
      kept.evaluate((pre) => ({ top: pre.scrollTop, selected: getSelection()?.toString() }));
    assert.deepEqual(await left(), { top: DOWN, selected: LONG });
    await toldAgain(one, shown);
    assert.deepEqual(await left(), { top: DOWN, selected: LONG });
  });

  it("leaves the compared lines where they were scrolled to, and what is selected", async (t) => {
    const shown = (over: Partial<Shown> = {}) => doc({ places: [outside()], ...over });
    const one = await card(t, { shown: shown(), lines: MANY_LINES });
    const lines = one.frame.locator(".lines pre");
    await lines.evaluate((pre, down) => {
      pre.scrollTop = down;
      getSelection()?.selectAllChildren(pre);
    }, DOWN);
    const left = () =>
      lines.evaluate((pre) => ({ top: pre.scrollTop, selected: getSelection()?.toString() }));
    const before = await left();
    assert.equal(before.top, DOWN);
    assert.ok(before.selected?.includes("a line of the file"));
    await toldAgain(one, shown);
    assert.deepEqual(await left(), before);
  });

  it("keeps the copies open, and Escape shuts them and gives the focus back", async (t) => {
    const copies = [{ copy: 1, bytes: 10, pinned: false, savedAt: null }];
    const shown = (over: Partial<Shown> = {}) => doc({ places: [place({ copies })], ...over });
    const one = await card(t, { shown: shown() });
    const { frame, shut } = one;
    await tabTo(frame, "See");
    await frame.page().keyboard.press("Enter");
    await becomes(() => count(frame, "li"), 1);
    await toldAgain(one, shown);
    assert.equal(await count(frame, "li"), 1);
    await shut();
    assert.equal(await count(frame, "li"), 0);
    assert.equal(await focused(frame), "See");
  });

  it("leaves nothing of the first document open on another, where Escape does nothing", async (t) => {
    const copies = [{ copy: 1, bytes: 10, pinned: false, savedAt: null }];
    const skill = skillDoc({ places: [outside({ copies })] });
    const byId = {
      "mirror.list": { items: [DOC, OTHER].flatMap((id) => mirroredOf(skill, id)), next: null },
    };
    const { mine, frame, press, tell } = await card(
      t,
      { shown: skill, lines: changed },
      { answers: byId },
    );
    await press("See");
    await frame.locator("li").getByRole("button", { name: "See", exact: true }).click();
    await becomes(() => count(frame, "li pre"), 1);
    await press("Change");
    await tell({ doc: OTHER });
    await eventually(
      () => sent(mine, "history.compare").some((one) => (one as { was: { doc: string } }).was.doc === OTHER),
      "the other is read",
    );
    const open = async () => ({
      choosing: await offered(frame, "Save"),
      kept: await count(frame, "li pre"),
      copies: await count(frame, "li"),
    });
    const shut = { choosing: false, kept: 0, copies: 0 };
    assert.deepEqual(await open(), shut);
    await frame.evaluate(() =>
      window.addEventListener("keydown", (pressed) => {
        document.body.dataset.taken = String(pressed.defaultPrevented);
      }),
    );
    await inside(frame);
    await frame.page().keyboard.press("Escape");
    await becomes(() => frame.evaluate(() => document.body.dataset.taken), "false");
    assert.deepEqual(await open(), shut);
  });
});

/** A skill on whose card something asked of Tisty has not been answered yet. */
async function waiting(t: TestContext) {
  let answer = () => {};
  const pending = new Promise<ReturnType<typeof settled>>((done) => {
    answer = () => done(settled());
  });
  const copies = [{ copy: 1, bytes: 10, pinned: false, savedAt: null }];
  const places = [outside({ copies })];
  const shown = skillDoc({ here: "applied", places });
  const one = await card(
    t,
    { shown, lines: changed },
    { answers: { "mirror.drop": () => pending } },
  );
  await one.press("See");
  await one.press("Change");
  await radio(one.frame, "Only Claude Code").click();
  await tabTo(one.frame, "Take it out of this computer");
  await one.frame.page().keyboard.press("Enter");
  await becomes(() => button(one.frame, "Save").isDisabled(), true);
  return { ...one, answer };
}

const WRITING = [
  "Take it out of this computer",
  "Approve the change",
  "Discard",
  "Save",
];
const disabled = (frame: Frame) =>
  Promise.all(WRITING.map((name) => button(frame, name).isDisabled()));

describe("while something asked is on its way", () => {
  it("lets nothing else be written until it ends", async (t) => {
    const { frame, answer } = await waiting(t);
    assert.deepEqual(await disabled(frame), [true, true, true, true]);
    answer();
    await becomes(() => disabled(frame), [false, false, false, false]);
  });

  it("does not lose the focus once it ends", async (t) => {
    const { mine, frame, answer } = await waiting(t);
    answer();
    await becomes(() => disabled(frame), [false, false, false, false]);
    await eventually(() => sent(mine, "tree.show").length > 0, "the sidebar is told");
    const held = await frame.evaluate(() =>
      document.activeElement === document.body
        ? "nothing: the page itself"
        : document.activeElement?.textContent,
    );
    assert.equal(held, "Take it out of this computer");
  });

  it("does not take the focus back from where the person moved it meanwhile", async (t) => {
    const { mine, frame, answer } = await waiting(t);
    await button(frame, "Cancel").focus();
    answer();
    await becomes(() => disabled(frame), [false, false, false, false]);
    await eventually(() => sent(mine, "tree.show").length > 0, "the sidebar is told");
    assert.equal(await focused(frame), "Cancel");
  });

  it("goes on where it was when the button pressed is another one by then", async (t) => {
    const one = await card(t, { shown: hookDoc(), hooked: hookWorld() });
    const { frame, world } = one;
    await tabTo(frame, "Register");
    world.hooked = registeredWorld();
    await frame.page().keyboard.press("Enter");
    await becomes(() => offered(frame, "Take it out of the agents"), true);
    await becomes(() => focused(frame), "Take it out of the agents");
  });

  it("goes to what comes next when the button pressed is gone by then", async (t) => {
    const one = await card(t, { shown: skillDoc({ here: "applied" }) });
    const { frame, world } = one;
    await tabTo(frame, "Take it out of this computer");
    world.shown = skillDoc({ here: "declined" });
    await frame.page().keyboard.press("Enter");
    await becomes(() => offered(frame, "Take it out of this computer"), false);
    assert.equal(await focused(frame), "Apply here");
  });

  it("shuts with Escape only the last thing opened", async (t) => {
    const { frame, shut, answer } = await waiting(t);
    await inside(frame);
    await shut();
    assert.equal(await offered(frame, "Save"), false);
    assert.equal(await count(frame, "li"), 1);
    answer();
  });
});
