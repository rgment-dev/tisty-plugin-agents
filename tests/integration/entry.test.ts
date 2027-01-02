import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Answers } from "../../sdk/simulated.mjs";
import { refuses } from "../../sdk/simulated.mjs";
import {
  answersOf,
  becomes,
  called,
  card,
  count,
  factOf,
  hookDoc,
  offered,
  says,
  sent,
  settled,
  text,
  turnedDown,
  type World,
} from "../agents.ts";
import { ASIDE, ITEM, looked, PART, readShown, readWorld, SETTINGS, telling } from "../entries.ts";

describe("the entry the person had for a hook", () => {
  for (const [label, said, method, args] of [
    ["Take out Claude Code's entry", { items: [ITEM] }, "files.setAside", { of: SETTINGS, part: PART, says: JSON.stringify(ITEM) }],
    ["Put it back", { out: [ASIDE] }, "files.putBack", { aside: "a1" }],
  ] as const)
    it(`offers «${label}» with its whole item`, async (t) => {
      const { mine, press } = await card(t, readShown(), { answers: telling(() => said) });
      await press(label);
      assert.deepEqual(sent(mine, method), [args]);
    });

  for (const [label, method] of [
    ["Yes, put it back", "files.putBack"],
    ["No, leave it without this script", "files.forgetAside"],
  ] as const)
    it(`asks what to do with one that was left out, and takes «${label}»`, async (t) => {
      const left = { shown: hookDoc(), hooked: readWorld({ known: looked }) };
      const { mine, press } = await card(t, left, { answers: telling(() => ({ out: [ASIDE] })) });
      await press(label);
      assert.deepEqual(sent(mine, method), [{ aside: "a1" }]);
    });

  it("offers them back once the hook leaves the files of the assistants", async (t) => {
    const { mine, press } = await card(t, readShown(), { answers: telling(() => ({ out: [ASIDE] })) });
    await press("Take it out of the agents");
    await becomes(() => called(mine, "files.putBack").length, 1);
    const order = mine.calls.map(({ method }) => method).filter((one) => ["mirror.drop", "processes.drop", "files.putBack"].includes(one));
    assert.deepEqual(order, ["mirror.drop", "mirror.drop", "processes.drop", "files.putBack"]);
  });

  it("leaves the hook out though they do not want them back", async (t) => {
    const { mine, frame, press } = await card(t, readShown(), {
      answers: () => ({ ...telling(() => ({ out: [ASIDE] }))(), "files.putBack": async () => ({ ...settled("declined"), ...(await turnedDown()) }) }),
    });
    await press("Take it out of the agents");
    await becomes(() => called(mine, "files.putBack").length, 1);
    assert.equal(called(mine, "processes.drop").length, 1);
    assert.equal(await count(frame, "[role=alert]"), 0);
  });

  it("shows it is out after the yes, though Tisty was busy when it was read again", async (t) => {
    const reading = { busy: 0, isOut: false };
    const busily = (world: World): Answers => {
      const mirrors = answersOf(world)["mirror.list"] as () => never;
      return {
        ...telling(() => (reading.isOut ? { out: [ASIDE] } : { items: [ITEM] }))(),
        "mirror.list": () => {
          if (reading.busy === 0) return mirrors();
          reading.busy -= 1;
          return refuses("busy")();
        },
        "files.setAside": () => {
          Object.assign(reading, { isOut: true, busy: 2 });
          return { answer: "done" as const, aside: "a1" };
        },
      };
    };
    const { frame, press } = await card(t, readShown(), { answers: busily });
    await press("Take out Claude Code's entry");
    await becomes(() => offered(frame, "Put it back"), true);
    assert.equal(reading.busy, 0);
    assert.equal(await count(frame, "[role=alert]"), 0);
  });

  it("is only told when it does not stand alone, and offered on a locked hook", async (t) => {
    const OFFERS = /entry|put it back|leave it without/i;
    const now = { items: [{ ...ITEM, hooks: [...ITEM.hooks, { type: "command", command: "echo done" }] }] as unknown[] };
    const { frame, open, tell } = await card(t, readShown(), { answers: telling(() => now) });
    const buttons = async (on: typeof frame) => (await on.locator("button").allTextContents()).filter((one) => OFFERS.test(one));
    await says(frame, "because it runs something else too");
    assert.deepEqual(await buttons(frame), []);
    now.items = [ITEM];
    const locked = await open();
    await tell({ locked: true }, locked);
    await says(locked, "Claude Code still has this script in ~/.claude/settings.json");
    assert.ok((await text(locked)).includes("so it runs twice"));
    assert.deepEqual(await buttons(locked), ["Take out Claude Code's entry"]);
  });

  it("is not looked for without files.read", async (t) => {
    const { mine, frame } = await card(t, readShown(), { answers: telling(() => ({ items: [ITEM] })), without: ["files.read"] });
    assert.deepEqual([...called(mine, "files.listAside"), ...called(mine, "files.read")], []);
    assert.match((await factOf(frame, "This computer")) ?? "", /^Registered/);
    assert.equal(await offered(frame, "Take out Claude Code's entry"), false);
  });
});

describe("whose words a hook says", () => {
  const AT_NOON = "2026-07-22T12:00:00.000Z";
  const saidBy = (by: object | null) => (world: World) => ({
    "docs.get": () => ({ ...(answersOf(world)["docs.get"] as (args: object) => object)({ id: "2026-4" }), changedAt: AT_NOON, by }) as never,
  });

  it("tells the proposal they came from", async (t) => {
    const { frame } = await card(t, readShown(), { answers: saidBy({ kind: "agent", name: "Claude Code" }) });
    await says(frame, "An agent's proposal (Claude Code, the last to change it)");
  });

  it("tells nothing of the person's own", async (t) => {
    const { frame } = await card(t, readShown(), { answers: saidBy({ kind: "person", name: null }) });
    assert.equal(await factOf(frame, "Came from"), null);
  });
});
