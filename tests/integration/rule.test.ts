import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { asked, becomes, card, doc, factOf, onScreen, place, says, sent } from "../agents.ts";

describe("a rule", () => {
  it("says who reads it, its path, size, copies and format", async (t) => {
    const copies = [
      { copy: 1, bytes: 1, pinned: false, savedAt: null },
      { copy: 2, bytes: 1, pinned: false, savedAt: null },
    ];
    const shown = doc({ places: [place({ copies })] });
    const { mine, frame, press } = await card(t, { shown });
    assert.equal(await factOf(frame, "Read by"), "Claude");
    assert.ok((await factOf(frame, "Written to"))?.includes(onScreen("~/.claude/rules/style.md")));
    assert.equal(await factOf(frame, "Size"), "9 B");
    assert.equal(await factOf(frame, "File copies"), "2 on this computer · See");
    assert.equal(await factOf(frame, "Format"), "Markdown · LF");
    await press("Copy the path");
    assert.deepEqual(sent(mine, "card.copyPath"), [
      { kind: "place", place: "claude", path: "rules/style.md" },
    ]);
    assert.deepEqual(sent(mine, "ui.copy"), []);
  });

  for (const [bytes, said, tone] of [
    [29 * 1024, "29.7 kB · close to the 32 KiB Codex reads", "amber"],
    [40_000, "40.0 kB · past the 32 KiB Codex reads: it leaves the rest unread", "red"],
  ] as const)
    it(`warns that Codex reads so much of ${bytes} bytes`, async (t) => {
      const shown = doc({ level: "codex", name: "AGENTS.md", places: [place({ path: "{home}/.codex/AGENTS.md" })] });
      const { frame } = await card(t, { shown, body: "a".repeat(bytes) });
      assert.equal(await factOf(frame, "Size"), said);
      assert.equal(await frame.locator(`dd .${tone}`).first().textContent(), said);
    });

  it("is copied into another assistant's rule", async (t) => {
    const { mine, frame, press } = await card(t, { shown: doc({ given: ["codex"] }) });
    await press("Copy to Codex's rule");
    assert.deepEqual(asked(mine), [
      {
        method: "docs.create",
        args: { text: "---\nagent: codex/rule/AGENTS.md\ntitle: codex · AGENTS.md\n---\nUse tabs\n" },
      },
    ]);
    await says(frame, "Added to Codex's rule, as an edit of yours.");
  });
});

describe("a line a rule is read through", () => {
  it("is put back", async (t) => {
    const shown = doc({ places: [place({ path: "{home}/.gemini/shared-style.md" })], isUnled: true });
    const { mine, press } = await card(t, { shown });
    await press("Put the line back");
    const key = "gemini-line-shared-style.md";
    const line = "@shared-style.md";
    await becomes(() => sent(mine, "store.set"), [{ key, value: line }]);
    await becomes(
      () => asked(mine),
      [
        {
          method: "mirror.set",
          args: {
            mirrors: [
              {
                mirror: key,
                from: { things: [{ own: key }] },
                to: [{ place: "gemini", path: "GEMINI.md", part: { kind: "line", at: line } }],
                way: "out",
              },
            ],
          },
        },
      ],
    );
  });
});
