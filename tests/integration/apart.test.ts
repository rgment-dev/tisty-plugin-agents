import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { Mine } from "../../sdk/simulated.mjs";
import { called, card, doc, hookDoc, quiet, skillDoc } from "../agents.ts";
import { folderPage } from "../folder.ts";
import { shown, sidebar } from "../sidebar.ts";

interface Asked {
  readonly id: string;
  readonly required: boolean;
}

const manifest = JSON.parse(
  readFileSync(join(import.meta.dirname, "..", "..", "manifest.json"), "utf8"),
) as { readonly permissions: readonly Asked[] };
const optional = [
  ...new Set(manifest.permissions.filter((one) => !one.required).map((one) => one.id)),
];

const refused = (mine: Mine) => mine.calls.filter((one) => one.refused === "denied");

describe("each permission the person may take away", () => {
  it("is every one but the two that everything is read with", () => {
    const required = manifest.permissions.filter((one) => one.required).map((one) => one.id);
    assert.deepEqual(required, ["docs.read", "agents.read"]);
  });

  for (const id of optional) {
    const without = [id];

    it(`leaves the sidebar going without ${id}, and asks nothing it may not`, async (t) => {
      const { mine } = await sidebar(t, { without });
      assert.deepEqual(refused(mine), []);
      assert.equal(shown(mine), id === "ui.trees" ? 0 : 1);
    });

    if (id !== "ui.trees")
      it(`leaves the page of the folder going without ${id}`, async (t) => {
        const { mine, frame } = await folderPage(t, {}, { without });
        assert.deepEqual(refused(mine), []);
        assert.equal(await frame.locator("[role=alert]").count(), 0);
      });

    if (id !== "ui.cards")
      for (const [kind, shownDoc] of [
        ["rule", doc],
        ["skill", skillDoc],
        ["hook", hookDoc],
      ] as const)
        it(`leaves the card of a ${kind} going without ${id}`, async (t) => {
          const { mine, frame } = await card(t, { shown: shownDoc() }, { without });
          await quiet(mine);
          assert.deepEqual(refused(mine), []);
          assert.ok((await frame.locator("dl").count()) > 0);
          assert.ok(called(mine, "agents.get").length > 0);
        });
  }
});
