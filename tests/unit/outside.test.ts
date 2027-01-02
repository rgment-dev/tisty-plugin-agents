import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AgentPlace } from "tisty-api";
import type { Compared, Rights } from "../../src/core/card.ts";
import { choicesOf, type Version, versionsOf } from "../../src/core/outside.ts";
import { reachOf } from "../../src/core/places.ts";
import { changed, doc, outside, place } from "../samples.ts";

const compared = (over: Partial<Compared> = {}): Compared => ({
  lines: changed,
  cut: false,
  endings: false,
  veiled: 0,
  unseen: null,
  ...over,
});

const at = (path: string, over: Partial<AgentPlace> = {}) => outside({ path, ...over });
const gone = { kind: "outside", mine: true, gone: true } as const;

const versions = (
  places: readonly AgentPlace[],
  found: Readonly<Record<string, Compared | null>> = {},
) =>
  versionsOf(
    places,
    (path) => (path in found ? (found[path] ?? null) : compared()),
    (path) => ({ review: path, isSure: true }),
  );
const pathsOf = (all: readonly Version[]) => all.map((one) => one.places.map(({ path }) => path));

describe("the files that changed, grouped by what changed in them", () => {
  const two = [at("a"), at("b")];

  it("makes one of those that changed alike", () => {
    const all = versions(two);
    assert.deepEqual(pathsOf(all), [["a", "b"]]);
    assert.deepEqual(all[0]?.found, compared());
    assert.equal(all[0]?.barred, null);
    assert.equal(all[0]?.isGone, false);
    assert.equal(all[0]?.waits?.review, "a");
  });

  for (const [how, places, found] of [
    ["their lines differ", two, { b: compared({ lines: [{ side: "file", text: "four" }] }) }],
    ["their states differ", [at("a"), at("b", { state: { kind: "both" } })], {}],
    ["one holds more documents", [at("a"), at("b", { shared: 2 })], {}],
    ["their lines are cut", two, { a: compared({ cut: true }), b: compared({ cut: true }) }],
    ["a password is covered", two, { a: compared({ veiled: 1 }), b: compared({ veiled: 1 }) }],
    [
      "they could not be compared",
      two,
      { a: compared({ lines: [], unseen: "no" }), b: compared({ lines: [], unseen: "no" }) },
    ],
  ] as const)
    it(`keeps them apart when ${how}`, () => {
      assert.deepEqual(pathsOf(versions(places, found)), [["a"], ["b"]]);
    });

  it("groups them by how they stand, and tells nothing found, until all are compared", () => {
    const all = versions(two, { b: null });
    assert.deepEqual(pathsOf(all), [["a", "b"]]);
    assert.equal(all[0]?.found, null);
    const apart = versions([at("a"), at("b", { shared: 2 })], { b: null });
    assert.deepEqual(pathsOf(apart), [["a"], ["b"]]);
    assert.deepEqual(
      apart.map((one) => one.found),
      [null, null],
    );
  });

  it("makes one of the deleted ones, whatever was compared", () => {
    const places = [at("a", { state: gone }), at("b", { state: gone })];
    const all = versions(places);
    assert.deepEqual(pathsOf(all), [["a", "b"]]);
    assert.equal(all[0]?.isGone, true);
    assert.equal(all[0]?.barred, "gone");
  });
});

describe("why a change cannot come into its document", () => {
  const one = (over: Partial<AgentPlace>, found = compared()) => versions([at("a", over)], { a: found })[0]?.barred;

  it("is told of each way a file may stand", () => {
    assert.equal(one({ state: gone }), "gone");
    assert.equal(one({ state: { kind: "unproven" } }), null);
    assert.equal(one({ state: { kind: "both" }, shared: 2 }), "together");
    assert.equal(one({ state: { kind: "both" }, shared: 1 }), null);
    assert.equal(one({ state: { kind: "outside", mine: false, gone: false } }), "together");
    assert.equal(one({ shared: 2 }), null);
    assert.equal(one({}, compared({ lines: [], unseen: "no" })), null);
    assert.equal(one({}, compared({ cut: true })), null);
  });
});

describe("what may be pressed on a change", () => {
  const rights: Rights = {
    write: true,
    spread: true,
    hooks: true,
    choose: true,
    see: true,
    review: true,
    decide: true,
    copy: true,
    mark: true,
    copies: true,
    goBack: true,
    settle: true,
    seesSettling: true,
    isLocked: false,
    open: true,
    unasked: { see: false, copies: false, review: false, settle: false, hooks: false, figures: false },
  };
  const version = (barred: Version["barred"], waits = true): Version => ({
    places: [at("a")],
    found: null,
    barred,
    waits: waits ? { review: "a", isSure: true } : null,
    isGone: false,
  });

  for (const [how, barred, kind, choose, approves, discards] of [
    ["a change that may come in", null, "rule", true, true, true],
    ["one that may not", "together", "rule", true, false, true],
    ["a memory", null, "memory", true, true, false],
    ["a memory that may not", "together", "memory", true, false, false],
    ["who may not choose", null, "rule", false, false, false],
  ] as const)
    it(`is told for ${how}`, () => {
      const said = choicesOf(version(barred), doc({ kind }), { ...rights, choose });
      assert.deepEqual(said, { approves, discards });
    });

  it("is nothing where Tisty has no window for it", () => {
    assert.deepEqual(choicesOf(version(null, false), doc(), rights), { approves: false, discards: false });
  });
});

describe("the other copies an approved change reaches", () => {
  const copy = (name: string, state: AgentPlace["state"]) => place({ name, path: name, state });
  const edited = { kind: "outside", mine: true, gone: false } as const;
  const places = [
    copy("First", edited),
    copy("Second", edited),
    copy("Codex", { kind: "synced" }),
    copy("Gemini", { kind: "pending" }),
    copy("Copilot", { kind: "both" }),
  ];

  it("leaves out all the approved ones, and tells the written from the waiting", () => {
    assert.deepEqual(reachOf(doc({ places }), places.slice(0, 2)), {
      also: "Codex, Gemini",
      waits: "Copilot",
    });
    assert.deepEqual(reachOf(doc({ places }), places.slice(0, 1)), {
      also: "Codex, Gemini",
      waits: "Second, Copilot",
    });
  });
});
