import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AgentDoc } from "tisty-api";
import { refuses } from "../../sdk/simulated.mjs";
import {
  becomes,
  button,
  card,
  changed,
  count,
  doc,
  focused,
  place,
  hookDoc,
  hookLook,
  meter,
  offered,
  outside,
  saying,
  says,
  sent,
  skillDoc,
  text,
} from "../agents.ts";
import { runsOf } from "../mirrored.ts";

const edited = () => ({ shown: doc({ places: [outside()] }), lines: changed });
const has = async (frame: Parameters<typeof text>[0], part: string) =>
  (await text(frame)).includes(part);
const copies = [{ copy: 1, bytes: 10, pinned: false, savedAt: null }];
const boxed = (frame: Parameters<typeof text>[0]) =>
  frame.evaluate(() => document.querySelector("dl")?.classList.contains("goes-on"));

describe("Escape and closing", () => {
  it("folds the kept copies and gives the focus back to their button", async (t) => {
    const shown = doc({ places: [place({ copies })] });
    const { frame, press, shut } = await card(t, { shown });
    await press("See");
    await shut();
    assert.equal(await count(frame, "li"), 0);
    assert.equal(await focused(frame), "See");
    await press("See");
    await press("See");
    assert.equal(await count(frame, "li"), 0);
    assert.equal(await focused(frame), "See");
  });

  it("folds the last thing opened first", async (t) => {
    const shown = skillDoc({ places: [outside({ copies, folder: "{home}/.claude/skills" })] });
    const { frame, press, shut } = await card(t, { shown, lines: changed });
    await press("See");
    await press("Change");
    await shut();
    assert.equal(await offered(frame, "Save"), false);
    assert.equal(await count(frame, "li"), 1);
    assert.equal(await focused(frame), "Change");
    await shut();
    assert.equal(await count(frame, "li"), 0);
    assert.equal(await focused(frame), "See");
  });

  it("gives the focus back to «Change» on Cancel", async (t) => {
    const { frame, press } = await card(t, { shown: skillDoc() });
    await press("Change");
    await press("Cancel");
    assert.equal(await offered(frame, "Save"), false);
    assert.equal(await focused(frame), "Change");
  });

  it("folds the details of a hook's check", async (t) => {
    const { frame, press, shut } = await card(t, { shown: hookDoc() });
    await press("Verify");
    await shut();
    assert.equal(await has(frame, "Registered, runs this Tisty"), false);
    assert.equal(await focused(frame), "Verify");
  });

  it("says a hook's latest call ran an earlier version only while the new one waits", async (t) => {
    const OLDER = "ran an earlier version";
    const metered = (version: string | null) => ({
      hooks: [meter({ version })],
      skills: [],
      countsSkills: true,
    });
    const { frame, world, open } = await card(t, {
      shown: hookDoc(),
      hooked: hookLook({ state: "changed", version: "v2" }),
      meters: metered("v1"),
    });
    await says(frame, OLDER);
    for (const [state, version] of [
      ["changed", "v2"],
      ["changed", null],
      ["registered", "v1"],
    ] as const) {
      world.hooked = hookLook({ state, version: "v2" });
      world.meters = metered(version);
      const again = await open();
      await says(again, "4 of 5");
      assert.equal(await has(again, OLDER), false);
    }
  });

  it("folds the details of a hook's grade", async (t) => {
    const meters = { hooks: [meter()], skills: [], countsSkills: true };
    const { frame, press, shut } = await card(t, { shown: hookDoc(), meters });
    await press("Details");
    assert.equal(await offered(frame, "Hide details"), true);
    await shut();
    assert.equal(await focused(frame), "Details");
  });

  it("says why there is nothing to compare, and forgets it once there is", async (t) => {
    let failing = true;
    const missing = refuses("missing");
    const answers = {
      "history.compare": () => (failing ? missing() : runsOf(changed)),
    };
    const { frame, tell } = await card(t, edited(), { answers });
    await saying(frame, "It is not here, or this plugin may not see it.");
    await tell();
    await says(frame, "It is not here");
    failing = false;
    await tell();
    await says(frame, "+ three");
    assert.equal(await has(frame, "It is not here"), false);
  });

  it("reads a distro again once a hook is registered there", async (t) => {
    const distros = [{ id: "{u}", name: "Ubuntu", state: "waiting" as const, kept: true }];
    const { mine, press } = await card(t, { shown: hookDoc(), hooked: hookLook({ distros }) });
    const looks = () =>
      sent(mine, "agents.getHook").filter((one) => "distro" in (one as object)).length;
    await press("Verify", 1);
    assert.equal(looks(), 1);
    await press("Register", 1);
    await becomes(looks, 2);
  });

  it("forgets a failed read once another succeeds", async (t) => {
    let failing = true;
    const shown: AgentDoc = doc();
    const get = () => (failing ? refuses("timeout")() : shown);
    const { frame, tell } = await card(t, {}, { answers: { "agents.get": get } });
    await saying(frame, null);
    await tell();
    await says(frame, "took too long");
    failing = false;
    await tell();
    await says(frame, "Read by");
    assert.equal(await has(frame, "took too long"), false);
  });

  it("goes on with the box of the rows Tisty drew above, and has its own when there is none", async (t) => {
    const { frame, tell } = await card(t, {}, { rowsAbove: true });
    assert.equal(await boxed(frame), true);
    await tell({ rowsAbove: false });
    assert.equal(await boxed(frame), false);
  });

  it("says its height again after each change of the document", async (t) => {
    const { mine, frame, tell } = await card(t);
    const before = sent(mine, "card.resize").length;
    const height = await frame.evaluate(() =>
      Math.ceil(document.getElementById("root")?.getBoundingClientRect().height ?? Number.NaN),
    );
    await tell();
    assert.equal(sent(mine, "card.resize").length, before + 1);
    assert.deepEqual(sent(mine, "card.resize").at(-1), { height });
    assert.equal(await button(frame, "Copy the path").count(), 1);
  });
});
