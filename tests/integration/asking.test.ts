import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { ItemChange, Lacks } from "tisty-api";
import type { Answers, Mine } from "../../sdk/simulated.mjs";
import {
  asked,
  called,
  card,
  count,
  DOC,
  doc,
  factOf,
  hookDoc,
  nap,
  offered,
  outside,
  READ_MS,
  sent,
  skillBody,
  skillDoc,
  text,
  turnedDown,
} from "../agents.ts";
import { review } from "../answered.ts";
import { asksToMake, folderPage } from "../folder.ts";
import { shown, sidebar, told } from "../sidebar.ts";

/** What opens the way to each, as Tisty tells it by the call that needs it. */
const OPENS: Readonly<Record<string, string>> = {
  "docs.create": "docs.add",
  "docs.setFields": "docs.organize",
  "reviews.list": "reviews.read",
  "mirror.set": "mirror.out",
  "processes.list": "processes.keep",
  "history.list": "history.read",
  "files.list": "files.read",
  "activity.get": "activity.read",
  "store.set": "store.own",
  "ui.open": "ui.open",
  "ui.copy": "ui.copy",
};
const NOTHING_GIVEN = [
  ...Object.values(OPENS),
  "docs.locked",
  "mirror.in",
  "mirror.obeyed",
  "platform.wsl",
  "events.hear",
  "mcp.guide",
];

const lacksOf = (method: string, ask: Lacks["ask"]) => ({
  lacks: { by: "person", permission: OPENS[method], ask } as const,
  assistants: null,
});

/** A Tisty that has not asked the person for any of them yet, and what they say once it does. */
const unasked = (yes: boolean): Answers => ({
  "permissions.check": ({ method }: { method: string }) => lacksOf(method, "now"),
  "permissions.ask": ({ method }: { method: string }) =>
    yes ? { lacks: null, assistants: null } : lacksOf(method, "settings"),
});
const how = (yes: boolean, answers: Answers = {}) => ({
  without: NOTHING_GIVEN,
  answers: { ...unasked(yes), ...answers },
});

/** Has what is denied lack a click, as Tisty says once the permission is given. */
const wantsClick = (frame: Frame) =>
  frame.evaluate(() => {
    const parse = JSON.parse;
    JSON.parse = (one: string) => {
      const read = parse(one);
      const lacks = read?.error?.data?.lacks;
      if (lacks) Object.assign(lacks, { permission: "gesture", ask: "now" });
      return read;
    };
  });

const questions = (mine: Mine) =>
  sent(mine, "permissions.ask").map((one) => (one as { method: string }).method);
const refused = (mine: Mine) => mine.calls.filter((one) => one.refused !== null);

describe("with nothing given but what draws it and what everything is read with", () => {
  it("draws the sidebar whole and asks nothing", async (t) => {
    const { mine } = await sidebar(t, how(true));
    assert.deepEqual(questions(mine), []);
    assert.deepEqual(refused(mine), []);
    const [{ items }] = sent(mine, "ui.setItems") as readonly { items: readonly ItemChange[] }[];
    assert.deepEqual(items.filter(({ hidden }) => hidden).map(({ id }) => id), ["sync-stop"]);
    assert.ok(shown(mine) > 0);
    const given = await sidebar(t);
    const heads = (one: Mine) => told(one).at(-1)?.rows.map(({ id, add }) => [id, add]);
    assert.deepEqual(heads(mine), heads(given.mine));
  });

  it("draws the page of the folder and asks nothing", async (t) => {
    const { mine, frame } = await folderPage(t, unasked(true), { without: NOTHING_GIVEN });
    assert.deepEqual(questions(mine), []);
    assert.deepEqual(refused(mine), []);
    assert.equal(await count(frame, "[role=alert]"), 0);
    for (const name of ["New skill", "New hook", "Look again"])
      assert.equal(await offered(frame, name), true, name);
  });

  for (const [kind, one] of [
    ["rule", doc],
    ["skill", skillDoc],
    ["hook", hookDoc],
  ] as const)
    it(`draws the card of a ${kind} and asks nothing`, async (t) => {
      const { mine, frame } = await card(t, { shown: one() }, how(true));
      assert.deepEqual(questions(mine), []);
      assert.deepEqual(refused(mine), []);
      assert.ok((await count(frame, "dl")) > 0);
    });
});

describe("a permission nobody asked for yet", () => {
  for (const [name, shownDoc, asks, does] of [
    ["Take it out of this computer", skillDoc({ here: "applied" }), "mirror.set", "mirror.pause"],
    ["Copy link", skillDoc(), "ui.copy", "ui.copy"],
    ["History", skillDoc(), "ui.open", "ui.open"],
  ] as const) {
    it(`is asked for once they press «${name}», which then goes on`, async (t) => {
      const { mine, press } = await card(t, { shown: shownDoc }, how(true));
      await press(name);
      assert.deepEqual(questions(mine), [asks]);
      assert.equal(called(mine, does).length, 1);
      const order = mine.calls.map((one) => one.method);
      assert.ok(order.indexOf("permissions.ask") < order.indexOf(does));
      await press(name);
      assert.deepEqual(questions(mine), [asks], "it is not asked for twice");
    });

    it(`does nothing when they say no to it at «${name}», and is offered no more`, async (t) => {
      const { mine, frame, press } = await card(t, { shown: shownDoc }, how(false));
      await press(name);
      assert.deepEqual(questions(mine), [asks]);
      assert.equal(called(mine, does).length, 0);
      assert.equal(await count(frame, "[role=alert]"), 0);
      assert.equal(await offered(frame, name), false);
    });
  }

  const SEE = "See what changes";
  const COPIES = "See the copies";
  const PROPOSED = "See what your agents propose";
  const copies = [{ copy: 1, bytes: 10, pinned: false, savedAt: null }];
  const differs = () => skillDoc({ here: "applied", places: [outside({ copies })] });
  const lets = (yes: boolean) => ({ ...how(yes), without: ["reviews.read", "history.read"] });

  it("to compare is asked for by what shows it, and can be chosen without it", async (t) => {
    const { mine, frame, press } = await card(t, { shown: differs() }, lets(true));
    assert.deepEqual(called(mine, "history.compare"), []);
    assert.equal(await offered(frame, "Approve the change"), true);
    assert.ok(!(await text(frame)).includes("Agents has no permission to compare"));
    await press(SEE);
    assert.deepEqual(questions(mine), ["reviews.list"]);
    assert.equal(called(mine, "history.compare").length, 1);
    assert.equal(await offered(frame, SEE), false);
  });

  it("to see the copies is asked for by what shows them", async (t) => {
    const { mine, frame, press } = await card(t, { shown: differs() }, lets(true));
    assert.deepEqual(called(mine, "history.list"), []);
    await press(COPIES);
    assert.deepEqual(questions(mine), ["history.list"]);
    assert.equal(called(mine, "history.list").length, 1);
    assert.equal(await offered(frame, COPIES), false);
  });

  it("to compare says where to give it once they said no", async (t) => {
    const { mine, frame, press } = await card(t, { shown: differs() }, lets(false));
    await press(SEE);
    assert.deepEqual(asked(mine), []);
    assert.ok((await text(frame)).includes("Agents has no permission"));
    assert.equal(await offered(frame, SEE), false);
  });

  it("to see what is proposed is asked for before it can be chosen", async (t) => {
    const { mine, frame, press } = await card(t, { shown: skillDoc(), proposals: [review()] }, how(true));
    assert.deepEqual(called(mine, "reviews.list"), []);
    assert.equal(await offered(frame, "Approve the change"), false);
    await press(PROPOSED);
    assert.deepEqual(questions(mine), ["reviews.list"]);
    assert.equal(called(mine, "reviews.list").length, 1);
    assert.equal(await offered(frame, PROPOSED), false);
  });

  it("to see what is proposed says where to give it once they said no", async (t) => {
    const { mine, frame, press } = await card(t, { shown: skillDoc(), proposals: [review()] }, how(false));
    await press(PROPOSED);
    assert.deepEqual(called(mine, "reviews.list"), []);
    assert.ok((await text(frame)).includes("Agents has no permission to show what your agents propose."));
    assert.equal(await offered(frame, PROPOSED), false);
  });

  it("to see what they ask to make is asked for from the page of the folder", async (t) => {
    const answers = { ...unasked(true), "reviews.list": { items: [asksToMake()], next: null } };
    const { mine, frame, press } = await folderPage(t, answers, { without: ["reviews.read"] });
    assert.deepEqual(called(mine, "reviews.list"), []);
    await press(PROPOSED);
    assert.deepEqual(questions(mine), ["reviews.list"]);
    assert.equal(called(mine, "reviews.list").length, 1);
    assert.equal(await offered(frame, PROPOSED), false);
  });

  it("to see how a hook runs is asked for from its card", async (t) => {
    const { mine, press } = await card(t, { shown: hookDoc() }, how(true));
    assert.deepEqual(called(mine, "processes.list"), []);
    await press("See where it runs");
    assert.deepEqual(questions(mine), ["processes.list"]);
    assert.deepEqual(sent(mine, "processes.list"), [{}]);
  });

  it("is asked for when they want to see how much a skill is used", async (t) => {
    const { mine, frame, press } = await card(
      t,
      { shown: skillDoc(), body: skillBody() },
      how(true),
    );
    assert.deepEqual(called(mine, "activity.get"), []);
    assert.equal(await factOf(frame, "Use"), null);
    await press("See how much it is used");
    assert.deepEqual(questions(mine), ["activity.get"]);
    assert.deepEqual(sent(mine, "activity.get"), [{ of: [{ doc: DOC }] }]);
  });

  it("is asked for before they write a new skill, and not after", async (t) => {
    const { mine, frame, press } = await folderPage(t, unasked(true), { without: NOTHING_GIVEN });
    await press("New skill");
    assert.deepEqual(questions(mine), ["docs.create"]);
    assert.equal(await count(frame, "dialog[open]"), 1);
  });

  it("is asked for to open what they just made", async (t) => {
    const without = ["ui.open"];
    const { mine, frame, press } = await folderPage(t, unasked(true), { without });
    await press("New skill");
    const said = frame.locator("dialog input[type=text]");
    await said.nth(0).fill("sweep");
    await said.nth(1).fill("Sweeps up");
    await press("Create skill");
    assert.deepEqual(questions(mine), ["ui.open"]);
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "made" }]);
  });

  it("leaves the button to be pressed again when Tisty wants a click of its own after the yes", async (t) => {
    const { mine, frame, press } = await card(t, { shown: skillDoc() }, how(true));
    await wantsClick(frame);
    await press("Copy link");
    assert.equal(called(mine, "ui.copy")[0]?.refused, "denied");
    assert.equal(await count(frame, "[role=alert]"), 0);
    assert.equal(await offered(frame, "Copy link"), true);
  });

  it("leaves the button there while they give it in Settings", async (t) => {
    const answers = {
      "permissions.ask": async ({ method }: { method: string }) => {
        await turnedDown();
        return lacksOf(method, "now");
      },
    };
    const { mine, frame, press } = await card(t, { shown: skillDoc() }, how(true, answers));
    await press("Copy link");
    await nap(READ_MS);
    assert.deepEqual(called(mine, "ui.copy"), []);
    assert.equal(await count(frame, "[role=alert]"), 0);
    assert.equal(await offered(frame, "Copy link"), true);
  });

  it("goes on to be refused, and says why, when Tisty brings up no more questions", async (t) => {
    const answers = { "permissions.ask": ({ method }: { method: string }) => lacksOf(method, "now") };
    const { mine, frame, press } = await card(t, { shown: skillDoc() }, how(true, answers));
    await press("Copy link");
    assert.equal(called(mine, "ui.copy")[0]?.refused, "denied");
    assert.equal(await count(frame, "p[role=alert]"), 1);
    assert.equal(await offered(frame, "Copy link"), true);
  });

  it("opens no window to write in when they say no", async (t) => {
    const { mine, frame, press } = await folderPage(t, unasked(false), { without: NOTHING_GIVEN });
    await press("New skill");
    assert.deepEqual(questions(mine), ["docs.create"]);
    assert.equal(await count(frame, "dialog[open]"), 0);
    assert.equal(await count(frame, "[role=alert]"), 0);
    assert.equal(await offered(frame, "New skill"), false);
  });

  for (const [command, asks, does] of [
    ["rule-new", ["docs.create"], "docs.create"],
    ["skill-new", ["docs.create", "ui.open"], "ui.open"],
    ["hook-new", ["docs.create", "ui.open"], "ui.open"],
    ["sync-all", ["mirror.set"], "places.ask"],
    ["import", ["files.list"], "places.ask"],
    ["look-again", ["files.list"], "places.ask"],
    ["tisty-own", ["ui.open"], "ui.open"],
  ] as const) {
    it(`is asked for by ${command}, which then goes on`, async (t) => {
      const { mine, run } = await sidebar(t, how(true));
      await run(command);
      assert.deepEqual(questions(mine), asks);
      assert.equal(called(mine, does).length, 1);
    });

    it(`leaves ${command} doing nothing, and not as failed, when they say no`, async (t) => {
      const { mine, run } = await sidebar(t, how(false));
      assert.equal((await run(command)).refused, null);
      assert.deepEqual(questions(mine), asks.slice(0, 1));
      assert.equal(called(mine, does).length, 0);
    });
  }
});
