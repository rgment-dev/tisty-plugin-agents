import type { MirrorSetArgs } from "tisty-api";
import { hookWorld, registeredWorld } from "../hooked.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Place, Shown } from "../shown.ts";
import {
  asked,
  becomes,
  card,
  changed,
  clashOf,
  count,
  factOf,
  hookDoc,
  offered,
  onScreen,
  place,
  radio,
  says,
  settled,
  skillBody,
  skillDoc,
  text,
  type World,
} from "../agents.ts";

const FOLDER = "{home}/.claude/skills";
const PATH = `${FOLDER}/tidy/SKILL.md`;
const SHARED = "{home}/.agents/skills";
const inClaude = (state: Place["state"]) => place({ path: PATH, state });
const shared = () => place({ path: `${SHARED}/tidy/SKILL.md` });
const pills = (on: Awaited<ReturnType<typeof card>>["frame"]) =>
  on.locator(".pill").allTextContents();

test("a file changed outside is seen, compared and overwritten, and the card says it is in sync", async (t) => {
  const edited: Shown = skillDoc({
    places: [inClaude("changed-outside")],
  });
  const overwritten = (world: World) => ({
    "reviews.open": () => {
      world.shown = { ...edited, places: [inClaude("in-step")] };
      world.lines = [];
      return { answer: "done" as const, things: [] };
    },
  });
  const { mine, frame, press } = await card(
    t,
    { shown: edited, body: skillBody(), lines: changed },
    { answers: overwritten },
  );
  assert.deepEqual(await pills(frame), ["Skill", "Changed outside", "Changed outside"]);
  await says(frame, "What changes:");
  await says(frame, "+ three");
  await press("Discard");

  assert.deepEqual(asked(mine), [
    { method: "reviews.open", args: { review: clashOf(PATH), suggest: "leave" } },
  ]);
  await becomes(() => pills(frame), ["Skill", "In sync", "In sync"]);
  assert.equal(await count(frame, ".notice"), 0);
  assert.equal(await offered(frame, "Discard"), false);
  assert.equal(await factOf(frame, "Syncs on this computer"), "Yes");
});

test("a skill of the shared folder is given to all and shows its new folders", async (t) => {
  const own = skillDoc({ level: "shared", places: [shared()] });
  const given = (world: World) => ({
    "docs.setFields": () => {
      world.shown = skillDoc({ places: [inClaude("in-step"), shared()] });
      return settled();
    },
  });
  const { frame, press } = await card(t, { shown: own, body: skillBody() }, { answers: given });
  const folders = () => frame.locator(".folder code").allTextContents();
  assert.deepEqual(await folders(), [onScreen("~/.agents/skills")]);

  await press("Give it to all");
  assert.equal(await radio(frame, "All your agents").isChecked(), true);
  await says(frame, "Written: a new copy");
  await press("Save");

  await becomes(folders, [onScreen("~/.claude/skills"), onScreen("~/.agents/skills")]);
  assert.ok((await factOf(frame, "For whom"))?.startsWith("All your agents"));
  assert.equal(await offered(frame, "Save"), false);
  assert.equal(await offered(frame, "Give it to all"), false);
});

test("a hook is registered, verified, tried once and taken out", async (t) => {
  const remembered = (world: World) => ({
    "mirror.set": ({ mirrors = [] }: MirrorSetArgs) => {
      world.hooked = registeredWorld();
      return { answer: "done" as const, mirrors: mirrors.map(({ mirror }) => mirror ?? ""), changes: [], more: false };
    },
    "processes.drop": () => {
      world.hooked = hookWorld();
      return settled();
    },
  });
  const ran = { code: 2, error: { text: "no rm", cut: false }, tookMs: 41 };
  const { mine, frame, press } = await card(t, { shown: hookDoc(), ran }, { answers: remembered });
  const stands = () => factOf(frame, "This computer");
  assert.ok((await stands())?.includes("Register"));

  await press("Register");
  await becomes(() => offered(frame, "Take it out of the agents"), true);
  assert.equal(await offered(frame, "Register"), false);
  await press("Verify");
  await says(frame, "Claude Code · Registered");
  await press("Try it once");
  await says(frame, "It ended with 2: it stops the call · 41 ms");
  await press("Take it out of the agents");

  await becomes(() => offered(frame, "Register"), true);
  assert.equal(await offered(frame, "Take it out of the agents"), false);
  assert.ok(!(await text(frame)).includes("Take it out of the agents"));
  assert.deepEqual(
    asked(mine).map(({ method }) => method),
    ["processes.keep", "mirror.set", "agents.runHook", "mirror.drop", "mirror.drop", "processes.drop"],
  );
});
