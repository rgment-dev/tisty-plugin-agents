import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AsideCard } from "tisty-api";
import { cameFrom } from "../../src/core/came.ts";
import { doublesIn, entriesOut, entryOf, runFrom } from "../../src/core/hook-entries.ts";
import type { Looked } from "../../src/core/hook-found.ts";
import { runsIn } from "../../src/core/hook-runs.ts";
import { type Known, seatsOf } from "../../src/core/hook-seats.ts";
import { headed, NOTHING, registered, runnable, wholeSaid } from "../hooked.ts";

const places = [runnable("claude", { uses: ["out", "runnable", "read"] })];
const known: Known = { ...NOTHING, places };
const SHELL = "^(Bash|PowerShell)$";
const hookOf = (script = "exit 0\n") => wholeSaid(headed({ "hook-agents": ["claude-code"] }), script);
const group = (matcher: string, ...commands: readonly string[]) => ({
  matcher,
  hooks: commands.map((command) => ({ type: "command", command })),
});
const OWN = "bash ~/.claude/hooks/Guard.sh";
const fileOf = (...items: readonly object[]) => [
  { agent: "claude-code", place: "claude", file: "settings.json", runs: runsIn("claude-code", { hooks: { PreToolUse: items } }) },
];
const same: Looked = { text: "exit 0\r\n", isCloned: false };

/** How the entries of a file stand, once their script was looked for. */
const states = (items: readonly object[], looked: Looked = same, hook = hookOf()) =>
  doublesIn(hook, fileOf(...items), false).map((one) => entryOf(one, hook, looked, places)?.state ?? null);

describe("an entry of the person's own for the script of a hook", () => {
  it("is offered when it says the same at the same moment, and named by its list", () => {
    const item = group(SHELL, OWN);
    const [one] = doublesIn(hookOf(), fileOf(item), false);
    const entry = one && entryOf(one, hookOf(), same, places);
    assert.deepEqual(entry, {
      agent: "claude-code",
      path: "{home}/.claude/settings.json",
      state: "offer",
      of: { place: "claude", file: "settings.json" },
      at: "hooks.PreToolUse",
      says: JSON.stringify(item),
      aside: null,
    });
  });

  it("is left alone for what would be lost or is not surely the same", () => {
    assert.deepEqual(states([group(SHELL, OWN), group(SHELL, OWN)]), ["twice"]);
    assert.deepEqual(states([group("^Write$", OWN)]), ["other-moment"]);
    assert.deepEqual(states([group(SHELL, OWN)], { text: "exit 1\n", isCloned: false }), ["script-changed"]);
    assert.deepEqual(states([group(SHELL, OWN, "echo done")]), ["shared"]);
    assert.deepEqual(states([group(SHELL, OWN)], null), ["unread"]);
    const speaking = "echo '{\"decision\":\"block\"}'\n";
    assert.deepEqual(states([group(SHELL, OWN)], { text: speaking, isCloned: false }, hookOf(speaking)), ["speaks"]);
    const beside = 'cat "$(dirname "$0")/list"\n';
    assert.deepEqual(states([group(SHELL, OWN)], { text: beside, isCloned: false }, hookOf(beside)), ["beside"]);
  });

  it("is none when only its name is the same, or it is the line of Tisty", () => {
    assert.deepEqual(states([group("^Write$", OWN)], { text: "exit 1\n", isCloned: false }), [null]);
    assert.deepEqual(states([group(SHELL, "bash ~/other.sh")]), []);
    assert.deepEqual(states([group(SHELL, "tisty run-script agents:guard.sh:claude-code")]), []);
  });

  it("is looked for only where Tisty runs the hook", () => {
    const hook = hookOf();
    const [waiting] = seatsOf(hook, known, null);
    const on = registered(hook, null, known);
    const [there] = seatsOf(hook, on, null);
    assert.ok(waiting && there);
    assert.deepEqual(runFrom(hook, waiting, known), []);
    assert.deepEqual(runFrom(hook, there, on), [{ agent: "claude-code", place: "claude" }]);
  });
});

describe("an entry that was taken out", () => {
  const card = (over: Partial<AsideCard> = {}): AsideCard => ({
    aside: "a1",
    asideAt: "2026-07-22T12:00:00.000Z",
    asideSaid: "",
    of: { place: "claude", file: "settings.json" },
    part: { at: "hooks.PreToolUse", kind: "item" },
    says: JSON.stringify(group(SHELL, OWN)),
    ...over,
  });
  const out = (cards: readonly AsideCard[], on = known) => {
    const hook = hookOf();
    const [seat] = seatsOf(hook, on, null);
    return seat ? entriesOut(cards, hook, seat, on).map(({ state, aside }) => [state, aside]) : [];
  };

  it("is out while Tisty runs the script there, and left out once it does not", () => {
    assert.deepEqual(out([card()], registered(hookOf(), null, known)), [["taken", "a1"]]);
    assert.deepEqual(out([card()]), [["left-out", "a1"]]);
  });

  it("is none of this hook when it runs something else or what it says is not told", () => {
    const others = [{ says: JSON.stringify(group(SHELL, "bash ~/other.sh")) }, { says: null }, { part: { at: "@x", kind: "line" } as const }];
    assert.deepEqual(out(others.map(card)), []);
  });
});

describe("whose words a document says", () => {
  const AT = "2026-07-22T12:00:00.000Z";
  it("is a proposal when an assistant or a plugin wrote them", () => {
    assert.deepEqual(cameFrom({ kind: "agent", name: "Claude Code" }, AT), { at: AT, via: "Claude Code" });
    assert.equal(cameFrom({ kind: "person", name: null }, AT), null);
    assert.equal(cameFrom(null, AT), null);
  });
});
