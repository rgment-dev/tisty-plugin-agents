import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MirrorState, ScriptState } from "tisty-api";
import type { Hook } from "../../src/core/hook-links.ts";
import { asks, type Known, lacksFolder, missedBy, runsNowhere, type Seat, type SeatState, seatsOf } from "../../src/core/hook-seats.ts";
import { cardOf, DISTRO, hookSaid, NOTHING, registered, runnable, wholeSaid } from "../hooked.ts";

const HOOK = wholeSaid();
const WRITTEN = "2026-07-20T12:00:00.000Z";
const seat = (known: Known, hook: Hook = HOOK, at: string | null = WRITTEN): Seat => seatsOf(hook, known, at)[0];
const carded = (known: Known, over: Parameters<typeof cardOf>[1]): Known => ({ ...known, scripts: new Map([["guard.sh", cardOf(HOOK, over)]]) });
const standsOf = (one: Seat) => one.stands.map(({ state }) => state);

describe("where a hook is", () => {
  it("is nowhere until the person registers it, and then in every file it was put in", () => {
    const before = seat(NOTHING);
    assert.deepEqual([before.state, before.isIn, asks(before)], ["waiting", false, true]);
    const after = seat(registered(HOOK));
    assert.deepEqual([after.state, after.isIn, asks(after), standsOf(after)], ["registered", true, false, ["there", "there"]]);
  });

  it("says when its document says something newer than what they approved", () => {
    assert.equal(seat(registered(HOOK), hookSaid({}, "exit 1\n")).state, "changed");
  });

  it("goes by all that is told of one approved before the plugin kept what it was", () => {
    const old = { ...NOTHING, scripts: new Map([["guard.sh", cardOf(HOOK)]]) };
    assert.deepEqual([seat(old).state, standsOf(seat(old))], ["registered", ["there", "there"]]);
    assert.equal(seat(old, HOOK, "2026-07-23T12:00:00.000Z").state, "changed");
    assert.equal(seat(old, hookSaid({ "hook-timeout": "20" })).state, "changed");
    assert.equal(seat(old, hookSaid({ "hook-agents": ["cursor"] })).state, "changed");
  });

  it("tells what keeps the script from running", () => {
    const told: Partial<Record<ScriptState, SeatState>> = {
      paused: "paused",
      away: "away",
      changed: "broken",
      unreadable: "broken",
      "no-program": "no-program",
      "distro-missing": "distro-missing",
    };
    for (const [state, said] of Object.entries(told)) {
      assert.equal(seat(carded(registered(HOOK), { state: state as ScriptState })).state, said, state);
    }
    assert.equal(asks(seat(carded(registered(HOOK), { state: "paused" }))), false);
  });

  it("is not for registering when its document does not say one script and when", () => {
    const unfit = [hookSaid({ "hook-timeout": "no" }), hookSaid({}, "")];
    for (const one of unfit) assert.deepEqual([seat(NOTHING, one).state, asks(seat(NOTHING, one))], ["unfit", false]);
    assert.equal(seat(registered(HOOK), unfit[0]).isIn, true);
  });
});

describe("the assistants of a hook", () => {
  const own = (state: MirrorState, over = {}) => seat(registered(HOOK, null, NOTHING, { state, said: "Said.", ...over }));

  it("are told by what its files hold now", () => {
    assert.deepEqual(standsOf(own("missing")), ["missing", "missing"]);
    const told = own("changed-outside", { waits: { review: "r1", isSure: true } });
    assert.deepEqual([standsOf(told), told.stands[0].said, told.stands[0].waits?.review], [["told", "told"], "Said.", "r1"]);
    assert.equal(missedBy(told).length, 2);
    assert.equal(asks(told), true);
  });

  it("are not missed where the plugin may not tell how their files stand", () => {
    assert.deepEqual([standsOf(own("unknown")), missedBy(own("unknown")).length], [["there", "there"], 0]);
  });

  it("without a folder or with no such moment are not missed unless there is no other", () => {
    const places = [runnable("claude")];
    const some = seat(registered(HOOK, null, { ...NOTHING, places }));
    assert.deepEqual([standsOf(some), missedBy(some).length, lacksFolder(some)], [["there", "no-folder"], 0, true]);
    const none = seat(registered(HOOK, null, { ...NOTHING, places: [] }));
    assert.deepEqual([runsNowhere(none), asks(none)], [true, true]);
  });
});

describe("a hook in the distros of this computer", () => {
  const known: Known = { ...NOTHING, distros: [DISTRO], places: [...NOTHING.places, runnable("l1", { suggested: "claude", distro: "Ubuntu" })] };

  it("is another one, registered and taken out apart", () => {
    const [here, there] = seatsOf(HOOK, registered(HOOK, "Ubuntu", known), WRITTEN);
    assert.deepEqual([here.state, there.state, there.distro, there.isIn], ["waiting", "registered", DISTRO, true]);
    assert.deepEqual(standsOf(there), ["there", "no-folder"]);
  });

  it("is still told in one that is gone", () => {
    const gone = seatsOf(HOOK, { ...registered(HOOK, "Ubuntu", known), distros: [] }, WRITTEN);
    assert.deepEqual(gone.map(({ distro }) => distro?.name ?? null), [null, "ubuntu"]);
  });
});
