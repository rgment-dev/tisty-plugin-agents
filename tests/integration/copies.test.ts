import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import {
  asked,
  becomes,
  card,
  count,
  doc,
  factOf,
  focused,
  offered,
  place,
  says,
  sent,
  skillDoc,
} from "../agents.ts";

const version = (n: number) => ({ place: "claude", file: "CLAUDE.md", version: String(n) });
const copies = [
  { copy: 1, bytes: 10, pinned: true, savedAt: null },
  { copy: 2, bytes: 20, pinned: false, savedAt: null },
  { copy: 3, bytes: 30, pinned: false, savedAt: null },
];
const kept = () => ({ shown: doc({ places: [place({ copies })] }) });
const items = (frame: Frame) => frame.locator("li").allTextContents();
const inRow = (frame: Frame, at: number, name: string) =>
  frame.locator("li").nth(at).getByRole("button", { name, exact: true });

describe("the kept copies of a file", () => {
  it("are listed newest first and the original last, once asked for", async (t) => {
    const { frame, press } = await card(t, kept());
    assert.deepEqual(await items(frame), []);
    await press("See");
    assert.deepEqual(await items(frame), [
      "copy #3 · 30 BSeePut back in the file",
      "copy #2 · 20 BSeePut back in the file",
      "the original, before Tisty · 10 B · never expiresSeePut back in the file",
    ]);
  });

  it("say when each was kept, and their number only where that is not known", async (t) => {
    const at = (copy: number, savedAt: string | null, pinned = false) => ({
      copy,
      bytes: 10,
      pinned,
      savedAt,
    });
    const dated = [at(1, "2026-06-01T09:05:00Z", true), at(2, "2026-06-02T09:05:00Z"), at(3, null)];
    const { frame, press } = await card(t, {
      shown: doc({ places: [place({ copies: dated })] }),
    });
    await press("See");
    const [third, second, first] = await items(frame);
    assert.match(third ?? "", /^copy #3 · 10 B/);
    assert.match(second ?? "", /^\w+, Jun 2 .*:05.* · 10 B/);
    assert.match(first ?? "", /^the original, before Tisty · \w+, Jun 1 .*:05.* · 10 B · never expires/);
  });

  it("reads one and puts it back over the file", async (t) => {
    const { mine, frame, press } = await card(t, kept());
    await press("See");
    await inRow(frame, 1, "See").click();
    await becomes(() => sent(mine, "history.get"), [{ of: version(2) }]);
    await becomes(() => frame.locator("li pre").allTextContents(), ["the whole file"]);
    await inRow(frame, 1, "See").click();
    await becomes(() => count(frame, "li pre"), 0);
    await inRow(frame, 2, "Put back in the file").click();
    await becomes(() => asked(mine), [{ method: "history.restore", args: { of: version(1) } }]);
  });

  it("are also seen from the folder of a skill", async (t) => {
    const shown = skillDoc({ places: [place({ copies, folder: "{home}/.claude/skills" })] });
    const { frame, press } = await card(t, { shown });
    await press("See");
    assert.equal((await items(frame)).length, 3);
  });

  for (const [what, over, locked] of [
    ["a memory", { kind: "memory" }, false],
    ["a locked document", {}, true],
  ] as const)
    it(`are read and never put back on ${what}`, async (t) => {
      const shown = doc({ ...over, places: [place({ copies })] });
      const { frame, press } = await card(t, { shown }, { locked });
      await press("See");
      assert.equal((await items(frame)).length, 3);
      assert.equal(await offered(frame, "Put back in the file"), false);
    });

  it("say how to give the permission to see them where it is missing", async (t) => {
    const { mine, frame } = await card(t, kept(), { without: ["history.read"] });
    assert.deepEqual(sent(mine, "history.list"), []);
    assert.equal(await factOf(frame, "File copies"), "No permission to see them");
    await says(frame, "no permission to show the copies kept of its files. Give it in Settings › Plugins");
    assert.equal(await offered(frame, "See"), false);
  });

  it("are read and never put back without the permission to do it", async (t) => {
    const { frame, press } = await card(t, kept(), { without: ["history.restore"] });
    await press("See");
    assert.equal((await items(frame)).length, 3);
    assert.equal(await offered(frame, "Put back in the file"), false);
  });

  it("fold with Escape, and the focus goes back to «See»", async (t) => {
    const { frame, press, shut } = await card(t, kept());
    await press("See");
    await shut();
    assert.deepEqual(await items(frame), []);
    assert.equal(await focused(frame), "See");
  });
});
