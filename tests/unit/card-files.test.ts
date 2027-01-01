import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isContendedBy, isTouched } from "../../src/core/card-files.ts";
import { reachIn } from "../../src/core/reach.ts";
import { carriedOf, filesOf, given } from "../mirrored.ts";
import { cardFile } from "../samples.ts";
import { doc, place, SHARED_PATH, skillDoc } from "../shown.ts";

describe("a file of a document", () => {
  it("is told where it is, who reads it and how much it weighs", () => {
    const [one] = filesOf(doc(), "Use tabs\n");
    assert.deepEqual(
      [one?.path, one?.folder, one?.unit, one?.agent, one?.readers, one?.bytes],
      ["~/.claude/rules/style.md", "~/.claude/rules/style.md", "~/.claude/rules/style.md", "claude", ["Claude"], 9].map(
        (said) => (typeof said === "string" ? said.replace("~", "{home}") : said),
      ),
    );
  });

  it("weighs what Tisty puts at its top too, and nothing known when it may say something else", () => {
    const at = { path: "{home}/.copilot/instructions/style.instructions.md" };
    assert.equal(filesOf(doc({ places: [place(at)] }), "Use tabs\n")[0]?.bytes, 9 + '---\napplyTo: "**"\n---\n'.length);
    assert.equal(filesOf(doc({ places: [place({ ...at, state: "changed-outside" })] }), "Use tabs\n")[0]?.bytes, null);
  });

  it("is of a skill by the folder it is in, and is read by those who share it", () => {
    const shown = skillDoc({ name: "tidy/more/how.md", places: [place({ path: SHARED_PATH.replace("SKILL.md", "more/how.md") })] });
    const [one] = filesOf({ ...shown, given: ["agents", "codex", "gemini"] });
    assert.deepEqual(
      [one?.folder, one?.unit, one?.readers],
      ["{home}/.agents/skills", "{home}/.agents/skills/tidy", ["Codex", "Gemini"]],
    );
  });

  for (const [over, touched, contended] of [
    [{ state: "changed-outside" }, true, false],
    [{ state: "missing" }, true, false],
    [{ state: "waiting" }, false, false],
    [{ state: "waiting", isComing: true }, true, false],
    [{ state: "changed-outside", isTheirs: true }, false, true],
    [{ state: "in-step", isLeft: true }, false, true],
    [{ state: "in-step" }, false, false],
  ] as const)
    it(`is ${touched ? "" : "not "}changed outside and ${contended ? "" : "not "}theirs with ${JSON.stringify(over)}`, () => {
      assert.deepEqual([isTouched(cardFile(over)), isContendedBy(cardFile(over))], [touched, contended]);
    });
});

describe("who a document for several does not reach", () => {
  const reach = (shown: Parameters<typeof carriedOf>[0], ...names: readonly string[]) =>
    reachIn(carriedOf(shown), names.map(given));

  it("is, of a rule, who has one file of its own, which a copy can be made for, and who keeps them to paste", () => {
    const told = reach(doc(), "claude", "codex", "copilot", "cursor");
    assert.deepEqual([told.missed, told.copyTo, told.isPasted], [["Codex", "Cursor"], ["codex", "copilot"], true]);
    assert.deepEqual(reach(doc({ level: "claude" }), "codex").missed, []);
  });

  it("is, of a skill, who reads none of its folders", () => {
    assert.deepEqual(reach(skillDoc({ level: "shared" }), "claude", "codex", "agents").missed, ["Claude"]);
    assert.deepEqual(reach(skillDoc(), "claude", "codex", "agents").missed, []);
  });

  it("tells apart who stopped getting it and who is not here", () => {
    const places = [given("agents"), { ...given("claude"), state: "moved" as const }, { ...given("kiro"), state: "missing" as const }];
    const told = reachIn(carriedOf(skillDoc()), places);
    assert.deepEqual([told.unasked, told.absent], [["Claude"], ["Kiro"]]);
  });
});
