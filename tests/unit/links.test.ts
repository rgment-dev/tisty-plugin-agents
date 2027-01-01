import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { MirrorAsked } from "tisty-api";
import { linksFor } from "../../src/core/links.ts";
import { SYNCED_PLACES } from "../../src/core/suggested.ts";

interface Kept {
  readonly of: object;
  readonly to: readonly { place: string; at: string; form: { as: string; head?: string } }[];
  readonly ways: { out: boolean; back: boolean };
  readonly asks: { out: boolean; back: boolean };
  readonly elsewhere: boolean;
  readonly first?: boolean;
  readonly born: Record<string, string>;
}

// What Tisty sets by itself for whoever comes from 1.61.1, as it keeps it.
const LINKS: { places: Record<string, string>; mirrors: Record<string, Kept> } = JSON.parse(
  readFileSync(join(import.meta.dirname, "..", "fixtures", "links-1.62.0.json"), "utf8"),
);

const askedAs = ([mirror, { of, to, asks, elsewhere, first, born }]: [string, Kept]) => {
  const { "as-is": asIs, "open-end": openEnd, ...rest } = born;
  return {
    mirror,
    from: { every: of },
    to: to.map(({ place, at, form: { as, head } }) => ({ place, path: at, ...(head && { head }), takes: as })),
    way: "both",
    asks: { in: asks.back, out: asks.out },
    elsewhere,
    ...(first && { first }),
    born: { ...rest, asIs, openEnd },
  };
};

const named = (all: readonly MirrorAsked[]) => all.map(({ mirror }) => mirror);

describe("the mirrors of the assistants", () => {
  it("say the very words Tisty set them with on the way from 1.61.1", () => {
    assert.deepStrictEqual(linksFor(new Set(Object.keys(LINKS.places)), "both"), Object.entries(LINKS.mirrors).map(askedAs));
  });

  it("go only to folders the person is suggested", () => {
    const suggested = new Set(SYNCED_PLACES.map(({ place }) => place));
    const goes = linksFor(suggested, "both").flatMap(({ to }) => to ?? []);
    assert.deepStrictEqual(new Set(goes.map(({ place }) => place)), suggested);
  });

  it("are only the ones with somewhere to go", () => {
    assert.deepStrictEqual(linksFor(new Set(), "both"), []);
    assert.deepStrictEqual(named(linksFor(new Set(["cursor"]), "both")), ["cursor-skills"]);
    assert.deepStrictEqual(named(linksFor(new Set(["antigravity", "agents"]), "both")), [
      "codex-skills",
      "dsh-skills",
      "all-rules",
      "all-skills",
    ]);
  });

  it("ask about nothing that comes back when they only go out", () => {
    const [one] = linksFor(new Set(["cursor"]), "out");
    assert.equal(one.way, "out");
    assert.equal("asks" in one, false);
  });
});
