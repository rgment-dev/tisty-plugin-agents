import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { TistyMethods } from "tisty-api";
import { refuses } from "../../sdk/simulated.mjs";
import { registeredWorld } from "../hooked.ts";
import {
  activity,
  activityBy,
  becomes,
  called,
  card,
  count,
  dayKey,
  dayOf,
  daysAgo,
  DOC,
  fullActivity,
  type How,
  hookDoc,
  quiet,
  quietActivity,
  says,
  sent,
  slowActivity,
} from "../agents.ts";
import { sidebar, told } from "../sidebar.ts";

type Asked = TistyMethods["activity.get"]["args"];
type Card = Awaited<ReturnType<typeof card>>;

const RAN = { change: 12, week: 25, month: 300 } as const;
const OPENER = ".since";
const MENU = "[role=menu]";
const MARK = { key: "count-from", of: { doc: DOC } };
const CHANGED = daysAgo(3);
CHANGED.setHours(9, 5, 0, 0);
const from = {
  change: `${dayKey(CHANGED)}T09:05`,
  week: `${dayKey(daysAgo(6))}T00:00`,
  month: undefined,
};
const ran = (runs: number) =>
  activity({
    days: [dayOf(dayKey(daysAgo(2)), { runs, stopped: 0, failed: 0, tookMs: 0 })],
    versions: [{ version: "v2", since: CHANGED.toISOString(), runs, score: 4 }],
  });
const periodOf = (asked: Asked) =>
  asked.from === from.change ? "change" : asked.from === from.week ? "week" : "month";
const byPeriod = (asked: Asked) => activityBy(() => ran(RAN[periodOf(asked)]))(asked);
const lastAsked = (mine: Card["mine"]) => sent(mine, "activity.get").at(-1) as Asked;

const hooked = (t: Parameters<typeof card>[0], how: How = {}) =>
  card(t, { shown: hookDoc(), hooked: registeredWorld() }, {
    ...how,
    answers: { "activity.get": byPeriod, ...(how.answers as object) },
  });
const opened = async (t: Parameters<typeof card>[0], how: How = {}) => {
  const shown = await hooked(t, how);
  await shown.frame.locator(OPENER).click();
  return shown;
};
const options = (frame: Frame) => frame.locator(`${MENU} button`).allTextContents();
const checked = (frame: Frame) => frame.locator("[aria-checked=true]").allTextContents();
const holds = (frame: Frame) => frame.evaluate(() => document.activeElement?.textContent ?? "");
const grade = (frame: Frame) => frame.locator(".grade").textContent();
const heightOf = (frame: Frame) =>
  frame.evaluate(() => document.getElementById("root")?.getBoundingClientRect().height);
const pick = async ({ mine, frame }: Card, name: string) => {
  await frame.locator(`${MENU} button`, { hasText: name }).click();
  await quiet(mine);
};

describe("from when the figures of a hook count", () => {
  it("starts at the last change, and offers the rest under the end of the line", async (t) => {
    const { mine, frame } = await opened(t);
    assert.deepEqual(sent(mine, "activity.get"), [
      { of: [{ doc: DOC }] },
      { of: [{ doc: DOC }], from: from.change },
    ]);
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
      assert.equal(lastAsked(mine).from, from[period]);
      await frame.locator(OPENER).click();
      assert.deepEqual(await checked(frame), [name]);
    });

  it("says from when the grade counts only beside the figures of other days", async (t) => {
    const shown = await opened(t, { answers: { "activity.get": activityBy(() => fullActivity()) } });
    await says(shown.frame, "calls went through unchecked");
    assert.equal(await grade(shown.frame), "2 of 5· before: 4");
    await pick(shown, "7 days");
    assert.equal(await grade(shown.frame), "2 of 5· before: 4· since the last change");
  });

  it("goes back to the last change in another document", async (t) => {
    const shown = await opened(t);
    await pick(shown, "30 days");
    await shown.tell({ doc: "another" });
    assert.equal(lastAsked(shown.mine).from, from.change);
  });

  it("counts from now, tells the sidebar, and offers to count it all again", async (t) => {
    const shown = await opened(t, {
      answers: {
        "activity.get": (asked: Asked) => {
          const isNow = asked.countFrom !== undefined && asked.countFrom > `${dayKey(daysAgo(1))}T`;
          return activityBy(() => (isNow ? quietActivity() : ran(12)))(asked);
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
    const [now, all] = called(mine, "store.set").map(({ args, refused }) => {
      const { value, ...rest } = args as { value: string };
      assert.deepEqual(rest, MARK);
      assert.equal(refused, null);
      return Date.now() - new Date(value).getTime();
    });
    assert.ok(now !== undefined && Math.abs(now) <= 120_000, `${now} ms`);
    assert.equal(Math.round((all ?? 0) / 86_400_000), 30);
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

  it("says why it could not count another period, and leaves the one of before", async (t) => {
    const shown = await opened(t, {
      answers: {
        "activity.get": (asked: Asked) =>
          periodOf(asked) === "week" ? refuses("busy")() : byPeriod(asked),
      },
    });
    await pick(shown, "7 days");
    assert.equal(await count(shown.frame, "[role=alert]"), 1);
    await says(shown.frame, "12 calls");
  });

  it("says why when store.set is denied, and still counts them", async (t) => {
    const shown = await opened(t, { answers: { "store.set": refuses("denied") } });
    await pick(shown, "Count from now");
    assert.equal(called(shown.mine, "store.set")[0]?.refused, "denied");
    assert.equal(await count(shown.frame, "[role=alert]"), 1);
    await says(shown.frame, "12 calls");
  });

  it("is counted whole when what was kept of it cannot be read", async (t) => {
    const { mine, frame } = await hooked(t, { answers: { "store.get": refuses("denied") } });
    assert.equal(called(mine, "store.get")[0]?.refused, "denied");
    await says(frame, "12 calls");
  });

  it("is what the sidebar counts from too", async (t) => {
    const mark = { key: "count-from", of: { doc: "guard" }, value: CHANGED.toISOString(), synced: false };
    const answers = { "store.getAll": { items: [mark], next: null } };
    const { mine } = await sidebar(t, { answers });
    assert.deepEqual(sent(mine, "activity.get"), [
      { of: [{ doc: "guard" }], countFrom: from.change },
    ]);
  });

  it("keeps what an earlier version did out of what the sidebar warns of", async (t) => {
    const versions = [{ version: "v2", since: CHANGED.toISOString(), runs: 12, score: null }];
    const answers = {
      "activity.get": (asked: Asked) =>
        activityBy(() => (asked.from === from.change ? activity() : { ...slowActivity(), versions }))(
          asked,
        ),
    };
    const { mine } = await sidebar(t, { answers });
    const rows = JSON.stringify(told(mine).at(-1));
    assert.ok(rows.includes("hook-on") && !rows.includes("hook-warns"), rows);
  });

  it("does not keep the sidebar from counting when store.getAll is denied", async (t) => {
    const { mine } = await sidebar(t, { answers: { "store.getAll": refuses("denied") } });
    assert.equal(called(mine, "store.getAll")[0]?.refused, "denied");
    assert.deepEqual(sent(mine, "activity.get"), [{ of: [{ doc: "guard" }] }]);
  });
});
