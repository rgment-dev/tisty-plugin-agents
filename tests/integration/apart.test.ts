import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { Mine } from "../../sdk/simulated.mjs";
import { wordsIn } from "../../src/words/index.ts";
import {
  called,
  card,
  doc,
  hookDoc,
  quiet,
  row,
  sent,
  skillDoc,
  skillMeter,
  text,
} from "../agents.ts";
import { folderPage, holding, paper, skillRow } from "../folder.ts";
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

  it("names what waits, what is there and what nobody used without a link once ui.open is taken away", async (t) => {
    const answers = {
      ...holding(
        [
          row("style", { label: "Style" }),
          skillRow("tidy", { everyone: false }),
        ],
        [paper("style", "all"), paper("tidy", "home")],
      ),
      "agents.getMeters": {
        hooks: [],
        skills: [skillMeter({ name: "tidy", uses: 0 })],
        countsSkills: true,
      },
      "agents.getReaders": {
        readers: [
          { id: "cline", name: "Cline", said: "unasked" as const, folder: "{home}/.cline", clashes: [] },
        ],
        short: [{ id: "tidy", name: "tidy", left: false, readers: [] }],
      },
    };
    const links = async (without: readonly string[]) => {
      const { mine, frame } = await folderPage(t, answers, { without });
      const named = frame.locator(".papers button, .idle button, .short .link, .files-waiting .link");
      const said = await text(frame);
      for (const one of ["Style", "tidy"]) assert.ok(said.includes(one), one);
      assert.equal(said.includes("Cline"), !without.includes("ui.open"));
      for (const one of await named.all()) await one.click();
      await quiet(mine);
      return [await named.count(), sent(mine, "ui.open").length];
    };
    const [many, opened] = await links([]);
    assert.ok(many >= 4, String(many));
    assert.equal(opened, many);
    assert.deepEqual(await links(["ui.open"]), [0, 0]);
  });

  it("leaves out of the card the way to Settings once ui.open is taken away", async (t) => {
    const shownDoc = skillDoc({ unasked: ["Cline"] });
    const goes = wordsIn("en").t("agentUnaskedGo");
    const open = await card(t, { shown: shownDoc });
    assert.equal(await open.frame.getByRole("button", { name: goes }).count(), 1);
    const shut = await card(t, { shown: shownDoc }, { without: ["ui.open"] });
    assert.equal(await shut.frame.getByRole("button", { name: goes }).count(), 0);
  });
});
