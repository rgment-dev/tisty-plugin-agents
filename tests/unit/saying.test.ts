import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { HookOverride, HookTried } from "tisty-api";
import { hookAgentNamed } from "../../src/core/assistants.ts";
import { addressOf, unfronted } from "../../src/core/front.ts";
import { latest } from "../../src/core/latest.ts";
import { faultsOf, skillOf } from "../../src/core/skill-head.ts";
import { type SkillUse, skillUseOf, tokensIn } from "../../src/core/skill-use.ts";
import { copiesSaid, formatOf, noteOf, sizeOf, syncsOf } from "../../src/ui/saying/facts.ts";
import { standsSaid, toolsNamed, triedSaid, warningsOf } from "../../src/ui/saying/hooks.ts";
import { usesSaid } from "../../src/ui/saying/skills.ts";
import { stamped } from "../../src/words/format.ts";
import { wordsIn } from "../../src/words/index.ts";
import { weigh } from "../../src/words/weigh.ts";
import type { Shown } from "../shown.ts";
import type { CardFile } from "../../src/core/card-files.ts";
import { carriedOf, filesOf } from "../mirrored.ts";
import { cardFile, hookLook, quietActivity, skillActivity, skillBody } from "../samples.ts";
import { doc, place, skillDoc } from "../shown.ts";
import { review } from "../answered.ts";

const words = wordsIn("en");
const headed = (...lines: string[]) =>
  ["---", "agent: a.md", "---", "---", ...lines, "---", "text"].join("\n");

const use = (over: Partial<SkillUse> = {}): SkillUse => ({
  uses: 3,
  byAgent: 2,
  byPerson: 1,
  lastAt: null,
  unseen: [],
  ...over,
});

describe("the header of a skill", () => {
  const read = (...lines: string[]) => skillOf(skillDoc(), headed(...lines))?.header;

  it("is read as YAML writes it, plain, quoted or in a block", () => {
    assert.deepEqual(read("name: 'it''s'", 'description: "a \\"b\\""'), {
      name: "it's",
      description: 'a "b"',
    });
    assert.deepEqual(read("name: tidy", "# a note", "", "description: |", "  one", "  two"), {
      name: "tidy",
      description: "one\ntwo",
    });
    assert.deepEqual(read("name: tidy", "description: >-", "  one", "", "  two"), {
      name: "tidy",
      description: "one  two",
    });
    assert.deepEqual(read("name: tidy", "description: one", "  two"), {
      name: "tidy",
      description: "one two",
    });
    assert.equal(read("name: tidy", 'description: "a\\qb"')?.description, "a\\qb");
  });

  it("is not read when YAML would refuse it or take it for something else", () => {
    for (const lines of [
      ["name: tidy"],
      ["name: tidy", "description: a: b"],
      ["name: tidy", "description: a #b"],
      ["name: tidy", "description: [a]"],
      ["name: tidy", "description: 'a"],
      ["name: tidy", 'description: "a'],
      ["name: tidy", "name: other", "description: a"],
      ["name: tidy", "description:", "- a"],
      ["name: tidy", "\tdescription: a"],
      ["not a key"],
    ])
      assert.equal(read(...lines), undefined, lines.join(" / "));
    assert.equal(skillOf(skillDoc(), "no header"), null);
    assert.equal(skillOf(skillDoc(), "---\nname: tidy"), null);
    assert.equal(skillOf(doc(), skillBody()), null);
  });

  it("is faulted only for what keeps the skill from being chosen", () => {
    const chosen = use({ byAgent: 0, byPerson: 3 });
    const kinds = (body: string, over: Shown = skillDoc()) =>
      faultsOf(over, body, chosen).map((one) => one.kind);
    assert.deepEqual(kinds(skillBody()), ["never-chosen"]);
    const forThePerson = skillBody().replace("name:", "disable-model-invocation: true\nname:");
    assert.deepEqual(kinds(forThePerson), []);
    assert.deepEqual(faultsOf(skillDoc(), "no header"), []);
  });
});

describe("the front of a document", () => {
  it("says where it lives, one address or a list, past a byte order mark", () => {
    assert.deepEqual(addressOf("\uFEFF---\nagent: [ 'a.md', \"crlf\" ]\n---\n"), ["a.md", "crlf"]);
    assert.deepEqual(addressOf("---\nagent:\n---\n"), []);
    assert.equal(unfronted("no front"), "no front");
  });
});

describe("what is said of a file", () => {
  it("tells its format with its line ends, mark and missing newline", () => {
    const body = "---\nagent: [a/guard.sh, crlf, bom, open-end]\n---\n";
    assert.equal(
      formatOf(carriedOf(doc({ name: "guard.sh" })), body, words),
      "SH · CRLF · BOM · no newline at the end",
    );
    assert.equal(formatOf(carriedOf(doc({ name: "guard.sh" })), "", words), "Plain text · LF");
    assert.equal(
      formatOf(carriedOf(doc()), "---\nagent: [a.md, as-is]\n---\n", words),
      "Markdown · line endings as written",
    );
  });

  it("warns past what Antigravity reads, and weighs other kinds without warning", () => {
    const heavy = cardFile({ agent: "antigravity", bytes: 25_000 });
    assert.equal(sizeOf(carriedOf(doc()), heavy, words)?.tone, "red");
    assert.deepEqual(sizeOf(carriedOf(skillDoc()), heavy, words), { value: "25.0 kB" });
    assert.equal(sizeOf(carriedOf(doc()), cardFile({ bytes: null }), words), null);
  });

  it("notes how a place takes the rule", () => {
    const note = (over: Partial<CardFile>, body = "Use tabs\n") => noteOf(carriedOf(doc(), body), cardFile(over), words);
    assert.equal(note({ state: "cannot" }, "---\npaths: src\n---\nUse tabs\n"), "Not for this agent");
    assert.equal(note({ state: "cannot" }), null);
    assert.match(note({ agent: "copilot" }) ?? "", /^Copilot CLI reads it/);
    assert.equal(note({}), null);
  });

  it("says whether it syncs here, and why not", () => {
    const paused = place({ state: "paused", path: "{home}/.gemini/shared-style.md" });
    const barred = place({ state: "unplaced" });
    const standing = (over: Partial<Shown> = {}) => {
      const shown = doc(over);
      return { doc: carriedOf(shown), files: filesOf(shown), here: shown.here, isOff: shown.isOff };
    };
    const cases: readonly (readonly [Partial<Shown>, string])[] = [
      [{ isOff: true }, "No, Agents does not sync"],
      [{ here: "declined" }, "No: not on this computer"],
      [{ places: [] }, "No"],
      [{ places: [barred] }, "Not allowed"],
      [{ places: [paused] }, "Paused"],
      [{ places: [place(), paused] }, "Yes, except Gemini (paused)"],
      [{ kind: "memory" }, "Tisty only reads it"],
    ];
    for (const [over, said] of cases) assert.equal(syncsOf(standing(over), words), said);
    assert.equal(
      syncsOf({ ...standing(), proposed: review() }, words),
      "Yes · an agent's change waits for your approval",
    );
  });
});

describe("how a try ended", () => {
  const tried = (over: Partial<HookTried> = {}): HookTried => ({
    answer: "done",
    code: 1,
    error: null,
    timedOut: false,
    tookMs: 1,
    needs: null,
    ...over,
  });

  it("says what the exit code does at each moment", () => {
    const said = (event: Parameters<typeof triedSaid>[1], over?: Partial<HookTried>) =>
      triedSaid(tried(over), event, undefined, words);
    assert.equal(said("before-tool"), "It ended with 1: it lets the call through");
    assert.equal(said("stop"), "It ended with 1: the turn ends");
    assert.equal(said("stop", { code: 2 }), "It ended with 2: it hands the turn back once");
    assert.equal(said("after-tool", { code: null }), "It ended with ?: it lets the call through");
    assert.equal(said("stop", { timedOut: true }), "It ran out of time: it lets the call through");
    assert.match(said("stop", { needs: "py" }), /^Nothing on this computer runs a \.py script/);
  });

  it("names a family of tools, or leaves it as it came", () => {
    assert.equal(toolsNamed("write", words), "Writing files");
    assert.equal(toolsNamed("web", words), "web");
    assert.equal(toolsNamed(undefined, words), "");
    assert.equal(hookAgentNamed("other"), "other");
  });
});

describe("figures and refusals in words", () => {
  it("says how a skill was used, by whom", () => {
    assert.equal(usesSaid(use({ uses: 0 }), words), "Not used in 30 days");
    const by = (over: Partial<SkillUse>) => usesSaid(use(over), words);
    assert.equal(by({ byPerson: 0 }), "3 times in 30 days · all chosen by the agent");
    assert.equal(by({ byAgent: 0 }), "3 times in 30 days · typed by you");
    assert.equal(by({ byAgent: 0, byPerson: 0 }), "3 times in 30 days");
  });

  it("tells who used a skill and when, or nothing where nobody could look", () => {
    const at = "2026-06-09T10:00:00Z";
    const read = { kind: "read", by: { kind: "agent", name: null }, about: null, ended: null, code: null } as const;
    const deed = { ...read, at, stopped: null, tookMs: null, version: null };
    assert.deepEqual(
      skillUseOf(skillActivity(3, { latest: [deed] })),
      use({ uses: 3, byAgent: 2, byPerson: 1, lastAt: at }),
    );
    assert.equal(skillUseOf(quietActivity()), null);
  });

  it("reckons a token for every four letters begun", () => {
    assert.deepEqual(["", " four ", "fives"].map(tokensIn), [0, 1, 2]);
  });

  it("weighs bytes in the unit that reads best", () => {
    assert.equal(weigh(Number.NaN, words), "—");
    assert.equal(weigh(999_999, words), "1.0 MB");
    assert.equal(weigh(12, words), "12 B");
  });

  it("weighs with the decimals of each language", () => {
    for (const [language, said] of [["en", "1.5 kB"], ["es", "1,5 kB"], ["fr", "1,5 kB"]] as const)
      assert.equal(weigh(1500, wordsIn(language)), said);
  });

  it("says that they are copies where no label does", () => {
    const kept = { of: { place: "claude", file: "CLAUDE.md" }, at: "", bytes: 9, by: null, name: null, first: false };
    const es = wordsIn("es");
    const said = (copies: Parameters<typeof copiesSaid>[0], isAllowed = true) => copiesSaid(copies, isAllowed, false, es);
    assert.equal(said([]), "sin copias");
    assert.equal(said([kept]), "1 copia");
    assert.equal(said([kept, { ...kept, first: true }]), "2 copias, con el original");
    assert.notEqual(said(null), said(null, false));
  });

  it("stamps today by the hour and another day with its date", () => {
    const now = new Date("2026-06-10T12:00:00Z");
    assert.doesNotMatch(stamped(words, "2026-06-10T09:00:00Z", now), /Jun/);
    assert.match(stamped(words, "2026-06-01T12:00:00Z", now), /Jun 1/);
  });

  it("asks as often as told and hears only the last answer, or its failure", async () => {
    const heard: unknown[] = [];
    const ask = latest(
      async (fails: boolean) => {
        if (fails) throw "no";
        return "yes";
      },
      (value) => heard.push(value),
      (why) => heard.push(why),
    );
    await Promise.all([ask(true), ask(false)]);
    await ask(true);
    assert.deepEqual(heard, ["yes", "no"]);
  });
});

describe("a hook Tisty leaves out so as not to override the person's", () => {
  const stands = (wouldOverride: HookOverride) => {
    const [seat] = hookLook().places;
    assert.ok(seat);
    return standsSaid({ ...seat, state: "would-override", wouldOverride }, words);
  };

  for (const [why, event, said] of [
    [
      "settings",
      "PreToolUse",
      "Your ~/.factory/settings.json has hooks of your own at PreToolUse, which Tisty's would override, so move them to ~/.factory/hooks.json or make them again with /hooks in Droid, and try again.",
    ],
    [
      "legacy",
      null,
      "Droid reads your hooks from the old ~/.factory/hooks/hooks.json, which Tisty's would override, so move that file to ~/.factory/hooks.json and try again.",
    ],
    [
      "emptied",
      "Stop",
      "Your ~/.factory/hooks.json leaves Stop as an empty list, so take that list out and try again.",
    ],
  ] as const)
    it(`says what would be overridden and how to mend it: ${why}`, () => {
      assert.equal(stands({ why, event }), said);
    });
});

describe("a hook while the agents' door is closed", () => {
  const SHUT = "The agents' door is closed, so the hook lets everything through without running";

  it("is said before any other warning, and not with the door open", () => {
    const over = { state: "registered" as const, kept: false, needs: "py" };
    const open = warningsOf(hookLook(over), words);
    assert.ok(open.length > 0 && !open.includes(SHUT));
    assert.deepEqual(warningsOf(hookLook({ ...over, doorOpen: false }), words), [SHUT, ...open]);
  });
});
