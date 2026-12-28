import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { HookMeter, TistyMethods } from "tisty-api";
import { refuses } from "../../sdk/simulated.mjs";
import {
  becomes,
  called,
  card,
  count,
  DOC,
  type How,
  hookDoc,
  hookLook,
  meter,
  quiet,
  says,
  sent,
  text,
} from "../agents.ts";
import { fullMeter } from "../samples.ts";
import { sidebar } from "../sidebar.ts";

type Asked = TistyMethods["agents.getMeters"]["args"];
type Card = Awaited<ReturnType<typeof card>>;

const RAN = { change: 12, week: 25, month: 300 } as const;
const OPENER = ".since";
const MENU = "[role=menu]";
const figures = (hook: HookMeter) => ({ hooks: [hook], skills: [], countsSkills: true });
const byPeriod = ({ period = "month" }: Asked) => figures(meter({ ran: RAN[period] }));

const hooked = (t: Parameters<typeof card>[0], how: How = {}) =>
  card(t, { shown: hookDoc(), hooked: hookLook({ state: "registered" }) }, {
    ...how,
    answers: { "agents.getMeters": byPeriod, ...(how.answers as object) },
  });
const opened = async (t: Parameters<typeof card>[0], how: How = {}) => {
  const shown = await hooked(t, how);
  await shown.frame.locator(OPENER).click();
  return shown;
};
const options = (frame: Frame) => frame.locator(`${MENU} button`).allTextContents();
const checked = (frame: Frame) => frame.locator("[aria-checked=true]").allTextContents();
const holds = (frame: Frame) => frame.evaluate(() => document.activeElement?.textContent ?? "");
const heightOf = (frame: Frame) =>
  frame.evaluate(() => document.getElementById("root")?.getBoundingClientRect().height);
const pick = async ({ mine, frame }: Card, name: string) => {
  await frame.locator(`${MENU} button`, { hasText: name }).click();
  await quiet(mine);
};

describe("from when the figures of a hook count", () => {
  it("starts at the last change, and offers the rest under the end of the line", async (t) => {
    const { mine, frame } = await opened(t);
    assert.deepEqual(sent(mine, "agents.getMeters")[0], { period: "change" });
    await says(frame, "12 calls");
    assert.deepEqual(await options(frame), [
      "Since the last change",
      "7 days",
      "30 days",
      "Count from now",
    ]);
    assert.deepEqual(await checked(frame), ["Since the last change"]);
    assert.equal(await count(frame, `${MENU} [role=separator]`), 1);
  });

  for (const [name, period] of [
    ["7 days", "week"],
    ["30 days", "month"],
  ] as const)
    it(`tells every figure of ${name}, and keeps it when the document changes`, async (t) => {
      const shown = await opened(t);
      const { mine, frame, tell } = shown;
      const before = await heightOf(frame);
      await pick(shown, name);
      await says(frame, `${RAN[period]} calls`);
      assert.equal(await count(frame, MENU), 0);
      assert.equal(await heightOf(frame), before);
      await tell();
      assert.deepEqual(sent(mine, "agents.getMeters").at(-1), { period });
      await frame.locator(OPENER).click();
      assert.deepEqual(await checked(frame), [name]);
    });

  it("says from when the grade counts only beside the figures of other days", async (t) => {
    const { score } = fullMeter();
    const shown = await opened(t, {
      answers: { "agents.getMeters": () => figures(meter({ ran: 12, score })) },
    });
    await says(shown.frame, "calls went through unchecked");
    assert.doesNotMatch(await text(shown.frame), /calls since the last change/);
    await pick(shown, "7 days");
    await says(shown.frame, "calls since the last change went through unchecked");
  });

  it("goes back to the last change in another document", async (t) => {
    const shown = await opened(t);
    await pick(shown, "30 days");
    await shown.tell({ doc: "another" });
    assert.deepEqual(sent(shown.mine, "agents.getMeters").at(-1), { period: "change" });
  });

  it("counts from now, tells the sidebar, and offers to count it all again", async (t) => {
    let markedAt: string | null = null;
    const shown = await opened(t, {
      answers: {
        "agents.getMeters": () => figures(meter({ ran: markedAt ? 0 : 12, markedAt })),
        "agents.setMeterMark": ({ on }: TistyMethods["agents.setMeterMark"]["args"]) => {
          markedAt = on ? "2026-06-10T10:00:00Z" : null;
          return { answer: "done" };
        },
      },
    });
    const { mine, frame } = shown;
    await pick(shown, "Count from now");
    await says(frame, "0 calls");
    await frame.locator(OPENER).click();
    assert.equal((await options(frame)).at(-1), "Count it all again");
    await pick(shown, "Count it all again");
    await says(frame, "12 calls");
    assert.deepEqual(sent(mine, "agents.setMeterMark"), [
      { id: DOC, on: true },
      { id: DOC, on: false },
    ]);
    assert.equal(called(mine, "agents.setMeterMark").every((one) => one.refused === null), true);
  });

  it("goes by the keys, and shuts with Escape back on its button", async (t) => {
    const { mine, frame } = await hooked(t);
    const { keyboard } = frame.page();
    await frame.locator(OPENER).focus();
    await keyboard.press("ArrowDown");
    await becomes(() => holds(frame), "Since the last change");
    await keyboard.press("ArrowUp");
    await becomes(() => holds(frame), "Count from now");
    await keyboard.press("Home");
    await keyboard.press("ArrowDown");
    await becomes(() => holds(frame), "7 days");
    await keyboard.press("Escape");
    await becomes(() => count(frame, MENU), 0);
    assert.match(await holds(frame), /^since/);
    await keyboard.press("ArrowUp");
    await keyboard.press("ArrowUp");
    await keyboard.press("Enter");
    await quiet(mine);
    await says(frame, `${RAN.month} calls`);
    assert.match(await holds(frame), /^since/);
  });

  it("goes on to what comes next with Tab, and shuts", async (t) => {
    const { frame } = await opened(t);
    await frame.page().keyboard.press("Tab");
    await becomes(() => count(frame, MENU), 0);
    assert.equal(await holds(frame), "Details");
  });

  it("shuts when they press elsewhere, and on its button again", async (t) => {
    const { frame } = await opened(t);
    await frame.locator(".score dt").first().click();
    await becomes(() => count(frame, MENU), 0);
    await frame.locator(OPENER).click();
    await becomes(() => count(frame, MENU), 1);
    await frame.locator(OPENER).click();
    await becomes(() => count(frame, MENU), 0);
  });

  for (const [where, squeeze] of [
    ["as tall as it asks to be", 0],
    ["cut right under its line", 90],
  ] as const)
    it(`is seen whole in a card ${where}`, async (t) => {
      const { mine, frame } = await hooked(t);
      const asked = sent(mine, "card.resize").at(-1) as { height: number };
      const height = asked.height - squeeze;
      await frame.page().evaluate((tall) => {
        const held = document.querySelector("iframe");
        if (held) held.style.height = `${tall}px`;
      }, height);
      await becomes(() => frame.evaluate(() => window.innerHeight), height);
      await frame.locator(OPENER).evaluate((one: HTMLElement) => one.click());
      const { top, bottom } = await frame.locator(MENU).evaluate((one) => {
        const { top, bottom } = one.getBoundingClientRect();
        return { top, bottom };
      });
      assert.ok(top >= 0 && bottom <= height, `from ${top} to ${bottom} of ${height}`);
    });

  it("draws no menu in a Tisty that counts no period, and tells its month", async (t) => {
    const { markedAt: _, ...older } = meter({ ran: 3 });
    const answers = {
      "agents.getMeters": ({ period }: Asked) =>
        period ? refuses("invalid")() : figures(older as HookMeter),
    };
    const { mine, frame } = await hooked(t, { answers });
    assert.deepEqual(sent(mine, "agents.getMeters"), [{ period: "change" }, {}]);
    assert.equal(await count(frame, OPENER), 0);
    assert.match(await text(frame), /3 calls · .*since Jun 1/);
  });

  it("says why it could not count another period, and leaves the one of before", async (t) => {
    const shown = await opened(t, {
      answers: {
        "agents.getMeters": (asked: Asked) =>
          asked.period === "week" ? refuses("busy")() : byPeriod(asked),
      },
    });
    await pick(shown, "7 days");
    assert.equal(await count(shown.frame, "[role=alert]"), 1);
    await says(shown.frame, "12 calls");
  });

  it("says why when agents.setMeterMark is denied, and still counts them", async (t) => {
    const shown = await opened(t, { answers: { "agents.setMeterMark": refuses("denied") } });
    await pick(shown, "Count from now");
    assert.equal(called(shown.mine, "agents.setMeterMark")[0]?.refused, "denied");
    assert.equal(await count(shown.frame, "[role=alert]"), 1);
    await says(shown.frame, "12 calls");
  });

  it("is what the sidebar asks too", async (t) => {
    const { mine } = await sidebar(t);
    assert.deepEqual(sent(mine, "agents.getMeters")[0], { period: "change" });
  });
});
