import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hookPlaces, SYNCED_PLACES } from "../../src/core/suggested.ts";

describe("the folders suggested to the person", () => {
  it("are the very ones Tisty gives on the way from 1.61.1, name and text", () => {
    assert.deepStrictEqual(Object.fromEntries(SYNCED_PLACES.map(({ place, at }) => [place, at])), {
      claude: "{env:CLAUDE_CONFIG_DIR|{home}/.claude}",
      codex: "{env:CODEX_HOME|{home}/.codex}",
      agents: "{env:DSH_AGENTS_HOME|{home}/.agents}",
      copilot: "{env:COPILOT_HOME|{home}/.copilot}",
      gemini: "{env:GEMINI_CLI_HOME|{home}}/.gemini",
      cursor: "{home}/.cursor",
      dsh: "{env:DSH_HOME|{home}/.dsh}",
      kiro: "{home}/.kiro",
      cline: "{home}/.cline",
      antigravity: "{env:GEMINI_CLI_HOME|{home}}/.gemini/config",
      "antigravity-skills": "{home}/.gemini/config",
      "antigravity-own": "{home}/.gemini/antigravity",
    });
  });

  it("have a name Tisty takes, and no two the same", () => {
    for (const isWindows of [true, false]) {
      const names = [...SYNCED_PLACES, ...hookPlaces(isWindows)].map(({ place }) => place);
      assert.equal(new Set(names).size, names.length);
      for (const name of names) assert.match(name, /^[a-z]([a-z0-9-]*[a-z0-9])?$/);
    }
  });

  it("look for Devin where it keeps its settings on each system", () => {
    const devin = (isWindows: boolean) =>
      hookPlaces(isWindows).find(({ place }) => place === "devin")?.at;
    assert.equal(devin(true), "{env:APPDATA|{home}/AppData/Roaming}/devin");
    assert.equal(devin(false), "{env:XDG_CONFIG_HOME|{home}/.config}/devin");
  });
});
