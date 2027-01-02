import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { TestContext } from "node:test";
import type { MirrorCard, MirrorEnd, VersionCard } from "tisty-api";
import type { Told } from "../../src/core/mirrors.ts";
import { type Answers, refuses } from "../../sdk/simulated.mjs";
import { called, count, DOC, doc, factOf, offered, place, says, sent } from "../agents.ts";
import { alerted, answered, no } from "../answered.ts";

const FILE = { place: "claude", file: "CLAUDE.md" };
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
const settled = (answer: "done" | "declined") => ({ answer, things: [], print: null, review: null });

const shown = (t: TestContext, over: Answers = {}) =>
  answered(
    t,
    { shown: doc({ places: [place()] }) },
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

  it("stay open on the one that was read when a newer one comes above it", async (t) => {
    let items = versions;
    const one = await shown(t, { "history.list": () => ({ items, next: null }) });
    await rows(one);
    const row = one.frame.locator("li").first();
    await row.getByRole("button", { name: "See", exact: true }).click();
    await row.locator("pre").waitFor();
    items = [{ ...versions[0], of: { ...FILE, version: "8" }, at: "2026-06-03T09:05:00Z" }, versions[0]];
    await one.tell();
    await one.frame.locator("li", { hasText: "Jun 3" }).waitFor();
    assert.equal(await one.frame.locator("li").nth(1).locator("pre").count(), 1);
    assert.equal(await one.frame.locator("li pre").count(), 1);
  });

  it("are not made up when they are not given", async (t) => {
    const { frame } = await shown(t, { "history.list": no });
    assert.match((await factOf(frame, "File copies")) ?? "", /could not be read/i);
    assert.equal(await offered(frame, "See"), false);
  });

  it("go unsaid with its files when no mirror keeps them, and when that cannot be told it says so", async (t) => {
    const none = await shown(t, { "mirror.list": { items: [], next: null } });
    assert.equal(await count(none.frame, "[role=alert]"), 0);
    const unread = await shown(t, { "mirror.list": refuses("behind") });
    await says(unread.frame, "How the files of this document stand could not be read.");
    for (const { frame } of [none, unread]) assert.equal(await offered(frame, "See"), false);
  });
});
