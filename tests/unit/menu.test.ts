import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assistantsIn, menuOf } from "../../src/core/menu.ts";
import type { Stance } from "../../src/core/stance.ts";
import { folder } from "../samples.ts";

const FOLDERS = [
  folder("root", null, "AGENTS"),
  folder("g", "root", "Global"),
  folder("old", "root", "Gemini"),
  folder("mine", "root", "Codex", "this"),
  folder("claude", "mine", "Claude", "this"),
  folder("project", "claude", "tisty", "this"),
  folder("loose", "mine", "Notes", "this"),
  folder("theirs", "root", "Laptop", "other"),
  folder("codex", "theirs", "Codex", "other"),
];

const stance = (over: Partial<Stance> = {}): Stance => ({
  folder: "root",
  home: "mine",
  held: 1,
  consented: true,
  allOn: true,
  agents: [
    { id: "claude", name: "Claude", on: true },
    { id: "gemini", name: "Gemini", on: false },
  ],
  ...over,
});
const ALL = { brings: true, syncs: true };
const shown = (all: ReturnType<typeof menuOf>) =>
  all.filter(({ hidden = false, folders }) => !hidden && folders?.length !== 0).map(({ id }) => id);

describe("the folders of the assistants", () => {
  it("are those of this computer with all in them, and the ones right in AGENTS", () => {
    assert.deepEqual(
      [...assistantsIn(FOLDERS)],
      [["old", "gemini"], ["claude", "claude"], ["project", "claude"]],
    );
    assert.deepEqual([...assistantsIn([])], []);
  });
});

describe("the options of the menu", () => {
  it("pause an assistant that goes on and let the other go on, each in its folders", () => {
    const all = new Map(menuOf(stance(), FOLDERS, ALL).map(({ id, folders }) => [id, folders]));
    assert.deepEqual(all.get("agent-pause"), ["claude", "project"]);
    assert.deepEqual(all.get("agent-resume"), ["old"]);
  });

  it("are none until something is brought to AGENTS, but for bringing it", () => {
    assert.deepEqual(shown(menuOf(stance({ held: 0, consented: false }), FOLDERS, ALL)), ["import"]);
    assert.deepEqual(shown(menuOf(stance({ consented: false }), FOLDERS, ALL)), ["sync-all", "look-again", "import"]);
  });

  it("go in the folder of every assistant though there are more folders than an option takes", () => {
    const inside = Array.from({ length: 250 }, (_, at) => folder(`p${at}`, "claude", `p${at}`, "this"));
    const all = new Map(menuOf(stance(), [...inside, ...FOLDERS], ALL).map(({ id, folders }) => [id, folders]));
    assert.equal(all.get("import")?.length, 200);
    assert.deepEqual(all.get("import")?.slice(0, 2), ["old", "claude"]);
    assert.equal(all.get("agent-pause")?.[0], "claude");
  });

  it("leave each assistant alone while all is stopped", () => {
    assert.deepEqual(shown(menuOf(stance({ allOn: false }), FOLDERS, ALL)), ["sync-all", "look-again", "import"]);
  });
});
