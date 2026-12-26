import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { headOf, lacksOf, skillNameFits, skillOf } from "../../src/core/skill-head.ts";
import { doc, skillDoc } from "../samples.ts";

const FRONT = "---\nagent: global/skill/tidy/SKILL.md\n---\n";
const read = (after: string) => headOf(skillDoc(), `${FRONT}${after}`);
const headed = (lines: string) => read(`---\n${lines}\n---\nwords\n`);

describe("the header of a skill", () => {
  it("is read, with no trouble and nothing lacking", () => {
    const head = headed("name: tidy\ndescription: Tidies up");
    assert.deepEqual(head?.header, { name: "tidy", description: "Tidies up" });
    assert.equal(head?.trouble, null);
    assert.deepEqual(head && lacksOf(head), []);
  });

  it("is told only of the file a skill opens with, once it is read", () => {
    assert.equal(headOf(skillDoc(), null), null);
    assert.equal(headOf(doc(), `${FRONT}words`), null);
    assert.equal(headOf(skillDoc({ name: "tidy/list.md" }), `${FRONT}words`), null);
  });

  for (const [how, after] of [
    ["is not there", "words\n"],
    ["is not at the top", "words\n---\nname: tidy\n---\n"],
  ] as const)
    it(`is missing when it ${how}, and lacks both`, () => {
      const head = read(after);
      assert.equal(head?.trouble, "missing");
      assert.equal(head?.split, null);
      assert.deepEqual(head && lacksOf(head), ["name", "description"]);
    });

  it("is unclosed with no closing line", () => {
    const head = read("---\nname: tidy\ndescription: Tidies up\n");
    assert.equal(head?.trouble, "unclosed");
    assert.equal(head?.split, null);
  });

  for (const [how, lines] of [
    ["has a line with no key", "name: tidy\nTidies up"],
    ["says a key twice", "name: tidy\nName: tidy\ndescription: Tidies up"],
    ["is indented with tabs", "name: tidy\ndescription: Tidies up\nmore:\n\t- one"],
    ["has a list for a name", "name:\n- tidy\ndescription: Tidies up"],
    ["has a colon in a plain value", "name: tidy\ndescription: Tidies: up"],
  ] as const)
    it(`cannot be read when it ${how}, and nothing is said to lack`, () => {
      const head = headed(lines);
      assert.equal(head?.trouble, "unread");
      assert.equal(head?.split, null);
      assert.equal(skillOf(skillDoc(), `${FRONT}---\n${lines}\n---\n`), null);
      assert.deepEqual(head && lacksOf(head), []);
    });

  it("keeps what can be guessed of one that cannot be read", () => {
    const head = headed('name: "tidy"\ndescription: Tidies: up');
    assert.deepEqual(head?.header, { name: "tidy", description: "Tidies: up" });
  });

  for (const [lines, lacks] of [
    ["description: Tidies up", ["name"]],
    ["name: tidy", ["description"]],
    ["name: tidy\ndescription:", ["description"]],
    ["name: ''\ndescription: \"\"", ["name", "description"]],
    ["license: MIT", ["name", "description"]],
    ["", ["name", "description"]],
  ] as const)
    it(`lacks ${lacks.join(" and ")} with ${JSON.stringify(lines)}`, () => {
      const head = headed(lines);
      assert.equal(head?.trouble, "lacks");
      assert.equal(head?.split, null);
      assert.deepEqual(head && lacksOf(head), lacks);
    });
});

describe("the name of a skill", () => {
  for (const [name, fits] of [
    ["tidy", true],
    ["a", true],
    ["tidy-2", true],
    ["a".repeat(64), true],
    ["a".repeat(65), false],
    ["", false],
    ["-tidy", false],
    ["tidy-", false],
    ["Tidy", false],
    ["tidy_up", false],
    ["tidy up", false],
    ["tidy.md", false],
  ] as const)
    it(`${fits ? "fits" : "does not fit"}: «${name.slice(0, 12)}», ${name.length} long`, () => {
      assert.equal(skillNameFits(name), fits);
    });
});
