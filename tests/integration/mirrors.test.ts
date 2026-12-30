import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MirrorCard } from "tisty-api";
import { refuses } from "../../sdk/simulated.mjs";
import { called, sent } from "../agents.ts";
import { alerted, no } from "../answered.ts";
import { CHECKED, folderPage } from "../folder.ts";
import { sidebar } from "../sidebar.ts";

const kept: MirrorCard = {
  mirror: "claude-main",
  of: { doc: "style" },
  way: "both",
  state: "in-step",
  said: "Up to date",
  may: ["run"],
  review: null,
  new: false,
  ends: [],
};
const mirrored = (answer: "done" | "waiting" | "declined" = "done") => ({
  "mirror.list": { items: [kept], next: null },
  "mirror.run": { answer, changes: [], more: false },
});
// Where nothing may be brought, looking again only keeps the files up.
const how = { without: ["agents.import"] };
const checked = { "agents.check": { ...CHECKED, folder: null, consented: false } };

describe("the round, once the mirrors keep the files of the assistants", () => {
  for (const [answer, told] of [
    ["done", []],
    ["waiting", ["Some files wait for you to decide. Open their documents and choose which side stays."]],
  ] as const)
    it(`is asked of them from the page, which tells what is left when it answers ${answer}`, async (t) => {
      const { mine, frame, press } = await folderPage(t, { ...checked, ...mirrored(answer) }, how);
      await press("Bring");
      assert.deepEqual(sent(mine, "mirror.run"), [{}]);
      assert.deepEqual(called(mine, "agents.runSync"), []);
      assert.deepEqual(await frame.locator("[role=alert]").allTextContents(), told);
    });

  it("says why on the page when it is denied", async (t) => {
    const answers = { ...checked, ...mirrored(), "mirror.run": no };
    const { mine, frame, press } = await folderPage(t, answers, how);
    await press("Bring");
    assert.equal(called(mine, "mirror.run")[0]?.refused, "denied");
    await alerted(frame);
  });

  it("is asked of them from the menu, and fails there when it is denied", async (t) => {
    const { mine, run } = await sidebar(t, { ...how, answers: mirrored() });
    assert.equal((await run("look-again")).ok, true);
    assert.deepEqual(sent(mine, "mirror.run"), [{}]);
    assert.deepEqual(called(mine, "agents.runSync"), []);
    const shut = await sidebar(t, { ...how, answers: { ...mirrored(), "mirror.run": no } });
    assert.equal((await shut.run("look-again")).refused?.message, "denied");
  });

  it("is of neither while Tisty cannot tell which keeps them, and says why", async (t) => {
    const { mine, frame, press } = await folderPage(t, { ...checked, "mirror.list": refuses("behind") }, how);
    await press("Bring");
    for (const one of ["mirror.run", "agents.runSync"]) assert.deepEqual(called(mine, one), []);
    assert.equal(await frame.locator("[role=alert]").count(), 1);
  });

  for (const [what, answers] of [
    ["there is none", { "mirror.list": { items: [], next: null } }],
    ["the person took them away", { "mirror.list": no }],
  ] as const)
    it(`is the one of before when ${what}`, async (t) => {
      const page = await folderPage(t, { ...checked, ...answers }, how);
      await page.press("Bring");
      assert.deepEqual(sent(page.mine, "agents.runSync"), [{}]);
      const menu = await sidebar(t, { ...how, answers });
      await menu.run("look-again");
      assert.deepEqual(sent(menu.mine, "agents.runSync"), [{}]);
      for (const mine of [page.mine, menu.mine]) assert.deepEqual(called(mine, "mirror.run"), []);
    });
});
