import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Compared, Rights } from "../../src/core/card.ts";
import { choicesOf, type Version, versionsOf } from "../../src/core/outside.ts";
import { reachOf } from "../../src/core/places.ts";
import type { CardFile } from "../../src/core/card-files.ts";
import { carriedOf } from "../mirrored.ts";
import { cardFile, changed } from "../samples.ts";
import { doc } from "../shown.ts";

const compared = (over: Partial<Compared> = {}): Compared => ({
  lines: changed,
  cut: false,
  endings: false,
  veiled: 0,
  unseen: null,
  ...over,
});

const at = (path: string, over: Partial<CardFile> = {}) =>
  cardFile({ path, state: "changed-outside", waits: { review: path, isSure: true }, ...over });
const gone = "missing" as const;

const versions = (
  files: readonly CardFile[],
  found: Readonly<Record<string, Compared | null>> = {},
) =>
  versionsOf(files, (path) => (path in found ? (found[path] ?? null) : compared()));
const pathsOf = (all: readonly Version[]) => all.map((one) => one.files.map(({ path }) => path));

describe("the files that changed, grouped by what changed in them", () => {
  const two = [at("a"), at("b")];

  it("makes one of those that changed alike", () => {
    const all = versions(two);
    assert.deepEqual(pathsOf(all), [["a", "b"]]);
    assert.deepEqual(all[0]?.found, compared());
    assert.equal(all[0]?.isGone, false);
    assert.equal(all[0]?.waits?.review, "a");
  });

  for (const [how, places, found] of [
    ["their lines differ", two, { b: compared({ lines: [{ side: "file", text: "four" }] }) }],
    ["their states differ", [at("a"), at("b", { state: "changed-both" })], {}],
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
    const apart = versions([at("a"), at("b", { state: "changed-both" })], { b: null });
    assert.deepEqual(pathsOf(apart), [["a"], ["b"]]);
    assert.deepEqual(
      apart.map((one) => one.found),
      [null, null],
    );
  });

  it("tells what was found though another file waits for nothing, and so is never compared", () => {
    const all = versions([at("a"), at("b", { waits: undefined })], { b: null });
    assert.deepEqual(all.map((one) => one.found), [compared(), null]);
  });

  it("makes one of the deleted ones, whatever was compared", () => {
    const places = [at("a", { state: gone }), at("b", { state: gone })];
    const all = versions(places);
    assert.deepEqual(pathsOf(all), [["a", "b"]]);
    assert.equal(all[0]?.isGone, true);
  });
});

describe("what may be pressed on a change", () => {
  const rights: Rights = {
    write: true,
    spread: true,
    add: true,
    hooks: true,
    knows: true,
    register: true,
    tries: true,
    settles: true,
    choose: true,
    see: true,
    review: true,
    decide: true,
    copy: true,
    mark: true,
    copies: true,
    goBack: true,
    files: true,
    organize: true,
    isLocked: false,
    open: true,
    unasked: { see: false, copies: false, review: false, hooks: false, figures: false },
  };
  const version = (over: Partial<Version> = {}): Version => ({
    files: [at("a")],
    found: null,
    waits: { review: "a", isSure: true },
    isGone: false,
    ...over,
  });

  for (const [how, isGone, kind, choose, approves, discards] of [
    ["a change", false, "rule", true, true, true],
    ["a deleted file, which brings nothing", true, "rule", true, false, true],
    ["a memory", false, "memory", true, true, false],
    ["a deleted memory", true, "memory", true, false, false],
    ["who may not choose", false, "rule", false, false, false],
  ] as const)
    it(`is told for ${how}`, () => {
      const said = choicesOf(version({ isGone }), carriedOf(doc({ kind })), { ...rights, choose });
      assert.deepEqual(said, { approves, discards });
    });

  it("is nothing where Tisty has no window for it", () => {
    assert.deepEqual(choicesOf(version({ waits: null }), carriedOf(doc()), rights), { approves: false, discards: false });
  });
});

describe("the other copies an approved change reaches", () => {
  const copy = (name: string, state: CardFile["state"]) => cardFile({ name, path: name, state });
  const edited = "changed-outside" as const;
  const files = [
    copy("First", edited),
    copy("Second", edited),
    copy("Codex", "in-step"),
    copy("Gemini", "to-write"),
    copy("Copilot", "changed-both"),
  ];

  it("leaves out all the approved ones, and tells the written from the waiting", () => {
    assert.deepEqual(reachOf(files, files.slice(0, 2)), {
      also: "Codex, Gemini",
      waits: "Copilot",
    });
    assert.deepEqual(reachOf(files, files.slice(0, 1)), {
      also: "Codex, Gemini",
      waits: "Second, Copilot",
    });
  });
});
