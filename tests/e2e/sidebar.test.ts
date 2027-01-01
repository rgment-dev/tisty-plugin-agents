import assert from "node:assert/strict";
import { test } from "node:test";
import type { TreeRow } from "tisty-api";
import type { Row } from "../../src/core/held.ts";
import { becomes, doc, factOf, founded, opens, place, places, quiet, readOf, roomy, row, sent } from "../agents.ts";
import { listed } from "../held.ts";
import { mirroredOf } from "../mirrored.ts";
import { sidebar, told } from "../sidebar.ts";

const CODEX = doc({ level: "codex", name: "AGENTS.md", places: [place({ path: "{home}/.codex/AGENTS.md" })] });
const MADE = "2026-01-01-card.md";

const rulesOf = (rows: readonly TreeRow[]): readonly string[] =>
  rows.flatMap((one) => [
    ...(one.kind === "section" && one.id === "rules"
      ? one.rows.flatMap((group) => (group.rows ?? []).map((held) => held.id ?? ""))
      : []),
    ...(one.kind === "folder" ? rulesOf(one.rows ?? []) : []),
  ]);

test("a new rule made from the sidebar opens, shows in the rows and has its card", async (t) => {
  const rows: Row[] = [row("a")];
  const { mine, run } = await sidebar(t, {
    answers: {
      "docs.list": () => listed(...rows),
      "docs.create": () => {
        rows.push(row(MADE, { level: "codex" }));
        return founded("done", MADE);
      },
      "docs.get": { ...readOf("Use tabs"), fields: { agent: "codex/rule/AGENTS.md" } },
      "mirror.list": { items: mirroredOf(CODEX), next: null },
      "places.list": places("codex"),
    },
  });
  const drawn = () => rulesOf(told(mine).at(-1)?.rows ?? []);
  assert.deepEqual(drawn(), ["a"]);

  await run("rule-new", "codex");

  assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: MADE }]);
  await becomes(drawn, ["a", MADE]);
  const opened = await opens(mine, "card.html");
  await roomy(opened);
  await quiet(mine);
  await becomes(() => factOf(opened, "Read by"), "Codex");
});
