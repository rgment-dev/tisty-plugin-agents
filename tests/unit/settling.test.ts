import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MirrorState } from "tisty-api";
import { type End, keptIn, type Told } from "../../src/core/mirrors.ts";
import { leaningFor } from "../../src/core/settling.ts";

const end = (at: string, state: MirrorState, review?: string | null): End => ({
  to: { place: at, file: "CLAUDE.md" },
  part: null,
  state,
  against: null,
  rivals: [],
  changedAt: null,
  said: "",
  stopped: null,
  ...(review !== undefined && { review }),
});
const card = (review: string | null, ...ends: End[]): Told => ({
  mirror: "all-rules",
  of: { doc: "x" },
  way: "both",
  state: "changed-both",
  said: "",
  may: [],
  review,
  ends,
});
const waits = (...cards: Told[]) => keptIn(cards).files.find(({ place }) => place === "claude")?.waits;

describe("what the mirrors leave to the person in a place of a document", () => {
  for (const state of ["waiting", "changed-outside", "changed-both", "blank"] as const)
    it(`is what opens with it, while the file is ${state}`, () => {
      assert.deepEqual(waits(card("o-1", end("claude", state))), { review: "o-1", isSure: true });
    });

  it("is nothing for a file in step beside one that waits, nor where nothing opens", () => {
    assert.equal(waits(card("o-1", end("claude", "in-step"), end("codex", "changed-both"))), undefined);
    assert.equal(waits(card(null, end("claude", "changed-both"))), undefined);
    assert.equal(waits(), undefined);
  });

  it("may be of another file while two of them wait, and then no side is marked", () => {
    const two = waits(card("o-1", end("claude", "changed-both"), end("codex", "waiting")));
    assert.deepEqual(two, { review: "o-1", isSure: false });
    assert.equal(two && leaningFor("file", two), undefined);
  });

  it("is of a deleted file only when no other waits", () => {
    assert.deepEqual(waits(card("o-1", end("claude", "missing"))), { review: "o-1", isSure: true });
    assert.equal(waits(card("o-1", end("claude", "missing"), end("codex", "waiting"))), undefined);
  });

  it("is what the file itself tells, whatever else of the document waits", () => {
    const others = [end("codex", "waiting", "o-2"), end("cursor", "missing", null)];
    for (const state of ["changed-both", "missing"] as const)
      assert.deepEqual(waits(card("o-2", end("claude", state, "o-1"), ...others)), { review: "o-1", isSure: true });
    assert.equal(waits(card("o-2", end("claude", "missing", null), ...others)), undefined);
  });

  it("is marked with the side they pressed", () => {
    const sure = { review: "o-1", isSure: true };
    assert.deepEqual((["file", "tisty"] as const).map((side) => leaningFor(side, sure)), ["take", "leave"]);
  });
});
