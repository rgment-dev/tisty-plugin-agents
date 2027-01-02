import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AgentRow, FileCard, PlaceCard } from "tisty-api";
import { filesIn, memoryFolders, offeredIn, onlyLeads, spotsIn, unreadIn } from "../../src/core/spots.ts";
import { fileCard, folder, row } from "../samples.ts";

const place = (name: string, over: Partial<PlaceCard> = {}): PlaceCard => ({
  place: name,
  kind: "folder",
  title: `.${name}`,
  state: "ready",
  uses: ["read"],
  distro: null,
  once: false,
  suggested: null,
  ...over,
});
const NAMES = ["claude", "codex", "agents", "copilot", "gemini", "cursor", "dsh"];
const SPOTS = spotsIn(NAMES.map((one) => place(one)));

/** What is offered when those files are in the folder of an assistant. */
const offered = (
  name: string,
  files: readonly (string | readonly [string, Partial<FileCard>])[],
  rows: readonly AgentRow[] = [],
  kept: readonly string[] = [],
) => {
  const cards = files.map((one) => (typeof one === "string" ? fileCard(name, one) : fileCard(name, ...one)));
  const seen = SPOTS.filter((one) => one.place === name).map((spot) => ({
    spot,
    files: cards.filter(({ of }) => of.file === spot.at || of.file?.startsWith(`${spot.at}/`)),
  }));
  const written = kept.map((file) => ({ mirror: "m", doc: "d", place: name, file, state: "in-step" }) as const);
  return offeredIn(seen, rows, { files: written });
};
const namesOf = (...of: Parameters<typeof offered>) => offered(...of).flatMap(({ files }) => files.map(({ name }) => name));

describe("where the files of the assistants are looked for", () => {
  it("is only in the folders they gave, when they may be read", () => {
    assert.deepEqual(spotsIn([place("claude")]).map(({ at }) => at), ["CLAUDE.md", "rules", "projects", "skills"]);
    for (const over of [{ uses: ["out"] }, { state: "missing" }, { distro: "Ubuntu" }] as const)
      assert.deepEqual(spotsIn([place("claude", over)]), []);
    assert.deepEqual(spotsIn([place("claude")], ["memory"]).map(({ at }) => at), ["projects"]);
  });

  it("asks for the ones they gave that may not be read, or for all when they gave none", () => {
    assert.deepEqual(unreadIn([place("claude", { uses: ["out"] }), place("codex")]).map((one) => one.place), ["claude"]);
    assert.deepEqual(unreadIn([place("claude")]), []);
    assert.deepEqual(unreadIn([]).map((one) => one.place), NAMES);
  });
});

describe("what could be brought", () => {
  for (const [name, files, found] of [
    ["claude", ["CLAUDE.md", "rules/a.md", "rules/b.txt", "settings.json"], ["CLAUDE.md", "rules/a.md"]],
    ["claude", ["rules/.hidden.md", "rules/.git/a.md", "rules/old.md.before-tisty"], []],
    ["claude", ["rules/app/manifest.json", "rules/app/a.md", "rules/own/b.md"], ["rules/own/b.md"]],
    ["claude", ["projects/p/memory/likes.md", "projects/p/notes.md"], ["projects/p/memory/likes.md"]],
    ["copilot", ["instructions/a.instructions.md", "instructions/b.md"], ["instructions/a.instructions.md"]],
    ["claude", ["skills/tidy/list.md", "skills/tidy/SKILL.md"], ["tidy/SKILL.md", "tidy/list.md"]],
    ["claude", ["skills/more/tidy/SKILL.md", "skills/loose.md"], []],
    ["agents", ["skills/more/tidy/SKILL.md"], ["more/tidy/SKILL.md"]],
    ["agents", ["skills/synced/tidy/SKILL.md", "skills/tisty-task/SKILL.md"], []],
    ["cursor", ["skills/tidy/SKILL.md", "skills/tidy/key.pem", "skills/tidy/node_modules/a.js"], ["tidy/SKILL.md"]],
  ] as const)
    it(`of ${files.join(", ")} in ${name} is ${found.join(", ") || "nothing"}`, () => {
      assert.deepEqual(namesOf(name, files), found);
    });

  it("leaves out what is larger than a document", () => {
    assert.deepEqual(namesOf("claude", [["CLAUDE.md", { bytes: 600 * 1024 }]]), []);
  });

  it("is a skill once, with its files that are no document yet", () => {
    const held = row("s", { kind: "skill", level: "shared", name: "tidy/SKILL.md", skill: "tidy" });
    const [skill, ...rest] = offered("agents", ["skills/tidy/SKILL.md", "skills/tidy/list.md"], [held]);
    assert.deepEqual(rest, []);
    assert.deepEqual([skill.key, skill.files.map(({ name }) => name)], ["codex/skill/tidy", ["tidy/list.md"]]);
  });

  it("is nothing a document says or Tisty writes", () => {
    const held = row("r", { kind: "rule", level: "claude", name: "rules/A.md" });
    assert.deepEqual(namesOf("claude", ["CLAUDE.md", "rules/a.md"], [held], ["claude.md"]), []);
  });

  it("counts the files but for what the assistants remember", () => {
    const all = offered("claude", ["CLAUDE.md", "skills/a/SKILL.md", "skills/a/b.md", "projects/p/memory/m.md"]);
    assert.equal(filesIn(all), 3);
  });

  it("marks the folder of this computer where a memory would go", () => {
    const folders = [folder("here", "home", "Claude"), folder("there", "other", "Claude"), folder("codex", "home", "Codex")];
    const all = offered("claude", ["projects/p/memory/m.md"]);
    assert.deepEqual(memoryFolders(all, folders, "home"), ["here"]);
    assert.deepEqual(memoryFolders(all, folders, null), []);
    assert.deepEqual(memoryFolders(offered("claude", ["CLAUDE.md"]), folders, "home"), []);
  });
});

it("tells a file with nothing but where to read Tisty's from one that says something", () => {
  assert.equal(onlyLeads("@tisty-rules.md\r\n\r\n@shared-style.md\r\n"), true);
  assert.equal(onlyLeads(""), true);
  assert.equal(onlyLeads("@tisty-rules.md\nLikes tabs\n"), false);
});
