import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { TestContext } from "node:test";
import type { MirrorCard, MirrorEnd, VersionCard } from "tisty-api";
import type { Told } from "../../src/core/mirrors.ts";
import { type Answers, refuses } from "../../sdk/simulated.mjs";
import { becomes, called, DOC, doc, place, sent } from "../agents.ts";
import { alerted, answered, no } from "../answered.ts";

const FILE = { place: "claude", file: "CLAUDE.md" };
const PATH = "{home}/.claude/CLAUDE.md";
const FIRST = "2026-06-01T09:05:00Z";
const LATER = { ...FILE, version: "7" };
const versions: VersionCard[] = [
  { of: LATER, at: "2026-06-02T09:05:00Z", bytes: 20, by: null, name: null, first: false },
  { of: { ...FILE, version: "1" }, at: FIRST, bytes: 10, by: null, name: null, first: true },
];
const end: MirrorEnd = {
  to: FILE,
  part: null,
  state: "in-step",
  against: null,
  rivals: [],
  changedAt: null,
  said: "Up to date",
  stopped: null,
};
const mirror = {
  mirror: "claude-main",
  of: { doc: DOC },
  way: "both",
  state: "in-step",
  said: "Up to date",
  may: [],
  review: null,
  ends: [end],
} as Told as MirrorCard;
const old = [{ copy: 1, bytes: 10, pinned: true, savedAt: FIRST }];
const settled = (answer: "done" | "declined") => ({ answer, things: [], print: null, review: null });

const shown = (t: TestContext, over: Answers = {}, without: readonly string[] = []) =>
  answered(
    t,
    { shown: doc({ places: [place({ copies: old })] }) },
    {
      "mirror.list": { items: [mirror], next: null },
      "history.list": { items: versions, next: null },
      "history.get": ({ after }: { after?: string }) => ({
        of: LATER,
        text: after ? "tabs" : "Use ",
        print: "p",
        veiled: 0,
        next: after ? null : "more",
      }),
      "history.restore": settled("done"),
      ...over,
    },
    { without },
  );
const rows = async ({ frame, press }: Awaited<ReturnType<typeof shown>>) => {
  await press("See");
  return frame.locator("li").allTextContents();
};

describe("the copies of a file the mirrors keep", () => {
  it("are those any file has, with the original told apart", async (t) => {
    const one = await shown(t);
    const [later, first, ...more] = await rows(one);
    assert.match(later ?? "", /Jun 2 .* · 20 B/);
    assert.match(first ?? "", /^the original, before Tisty · .*Jun 1 .* · 10 B · never expires/);
    assert.deepEqual(more, []);
    assert.deepEqual(sent(one.mine, "history.list"), [{ of: FILE }]);
  });

  it("are read whole and put back by the version the person pressed", async (t) => {
    const one = await shown(t);
    await rows(one);
    const row = one.frame.locator("li").first();
    await row.getByRole("button", { name: "See", exact: true }).click();
    await row.locator("pre", { hasText: "Use tabs" }).waitFor();
    assert.deepEqual(sent(one.mine, "history.get"), [{ of: LATER }, { of: LATER, after: "more" }]);
    await one.press("Put back in the file");
    assert.deepEqual(sent(one.mine, "history.restore"), [{ of: LATER }]);
    assert.deepEqual(called(one.mine, "agents.keep"), []);
    assert.deepEqual(called(one.mine, "agents.getCopy"), []);
  });

  it("say why when one is neither read nor put back", async (t) => {
    const one = await shown(t, { "history.get": no, "history.restore": no });
    await rows(one);
    await one.frame.locator("li").first().getByRole("button", { name: "See", exact: true }).click();
    await alerted(one.frame);
    await one.press("Put back in the file");
    assert.equal(called(one.mine, "history.restore")[0]?.refused, "denied");
    await alerted(one.frame);
  });

  for (const [what, over, without, times] of [
    ["one of the two writes is not given", {}, ["mirror.obeyed"], 0],
    ["nobody gave that place to be written", { "history.restore": refuses("unapproved") }, [], 1],
  ] as const)
    it(`go back with the call of before when ${what}`, async (t) => {
      const one = await shown(t, over, without);
      await rows(one);
      const back = one.frame.locator("li").last().getByRole("button", { name: "Put back in the file" });
      await back.click();
      await becomes(() => sent(one.mine, "agents.keep"), [
        { id: DOC, path: PATH, keep: "copy", copy: 1 },
      ]);
      assert.equal(called(one.mine, "history.restore").length, times);
      assert.equal(await one.frame.locator("[role=alert]").count(), 0);
    });

  it("close when their number goes to another copy", async (t) => {
    let items = versions;
    const one = await shown(t, { "history.list": () => ({ items, next: null }) });
    await rows(one);
    const row = one.frame.locator("li").first();
    await row.getByRole("button", { name: "See", exact: true }).click();
    await row.locator("pre").waitFor();
    items = [{ ...versions[0], of: { ...FILE, version: "8" }, at: "2026-06-03T09:05:00Z" }, versions[0]];
    await one.tell();
    await one.frame.locator("li", { hasText: "Jun 3" }).waitFor();
    assert.equal(await one.frame.locator("li pre").count(), 0);
  });

  for (const [what, over, without] of [
    ["are not given", { "history.list": no }, []],
    ["are of no file it knows", { "history.list": refuses("unfit") }, []],
    ["are none yet", { "history.list": { items: [], next: null } }, []],
    ["may not be asked for", {}, ["history.read"]],
    ["are kept by no mirror", { "mirror.list": { items: [], next: null } }, []],
  ] as const)
    it(`are the ones of before when they ${what}`, async (t) => {
      const one = await shown(t, over, without);
      const all = await rows(one);
      assert.equal(all.length, 1);
      await one.press("Put back in the file");
      assert.deepEqual(sent(one.mine, "agents.keep"), [{ id: DOC, path: PATH, keep: "copy", copy: 1 }]);
    });
});
