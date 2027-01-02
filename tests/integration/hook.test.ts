import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FieldsRead, FilesReadArgs, PlaceUse } from "tisty-api";
import { refuses } from "../../sdk/simulated.mjs";
import { hookAgentNamed } from "../../src/core/assistants.ts";
import { lineNamed, scriptNamed } from "../../src/core/hook-links.ts";
import { activity, answersOf, asked, becomes, called, card, factOf, hookDoc, offered, says, sent, text } from "../agents.ts";
import type { Known } from "../../src/core/hook-seats.ts";
import {
  changedWorld,
  DISTRO,
  GIVEN,
  headed,
  hookWorld,
  type HookWorld,
  registered,
  registeredWorld,
  runnable,
  WITH_DISTRO,
} from "../hooked.ts";

const shown = hookDoc();
const NAME = "guard.sh";
const THERE = scriptNamed(NAME, DISTRO.name);
const LINES = ["claude-code", "codex"].map((one) => lineNamed(NAME, one, null));
const LINES_THERE = ["claude-code", "codex"].map((one) => lineNamed(NAME, one, DISTRO.name));
const LEAVE = "Take it out of the agents";

type Mine = Awaited<ReturnType<typeof card>>["mine"];
const askedFor = (mine: Mine) => asked(mine).map(({ method }) => method);
const put = (mine: Mine) => sent(mine, "mirror.set").flatMap((one) => (one as { mirrors: { mirror: string }[] }).mirrors.map(({ mirror }) => mirror));
const kept = (mine: Mine) => sent(mine, "processes.keep").flatMap((one) => (one as { scripts: { name: string; place?: string }[] }).scripts);

/** One that runs in all but those, whose line is no longer in their file. */
const missing = (fields: FieldsRead, missed: readonly string[]): HookWorld => {
  const places = [
    ...GIVEN.places,
    runnable("factory"),
    ...missed.flatMap((one) => (one.includes("@") ? [runnable("copilot-other", { place: one.replace("@", "-"), title: `.copilot-${one.split("@")[1]}` })] : [])),
  ];
  return registeredWorld({
    fields,
    known: (hook) => {
      const all = registered(hook, null, { ...GIVEN, places });
      const gone = new Set(missed.map((one) => lineNamed(hook.name, one, null)));
      return { ...all, own: new Map([...(all.own ?? [])].map(([key, file]) => [key, gone.has(key) ? { state: "missing", said: "" } : file])) };
    },
  });
};

describe("a hook", () => {
  it("has the person read its script and then say yes to the line that runs it", async (t) => {
    const { mine, frame, press } = await card(t, { shown });
    assert.equal(await factOf(frame, "Runs"), "Before a tool · Terminal · 10 s at most · Claude Code, CodexChange");
    await says(frame, "Not registered here");
    assert.equal(await offered(frame, LEAVE), false);
    await press("Register");
    assert.deepEqual(askedFor(mine), ["processes.keep", "mirror.set"]);
    assert.deepEqual(kept(mine).map(({ name }) => name), [NAME]);
    assert.deepEqual(put(mine), LINES);
  });

  it("asks first for the folders of its assistants while none was given", async (t) => {
    const hooked = hookWorld({ known: { ...GIVEN, places: [] } });
    const answers = { "places.ask": { answer: "done" as const, items: [runnable("claude"), runnable("codex")] } };
    const { mine, press } = await card(t, { shown: hookDoc({ given: [] }), hooked }, { answers });
    await press("Register");
    assert.deepEqual(askedFor(mine), ["places.ask", "processes.keep", "mirror.set"]);
    assert.deepEqual(put(mine), LINES);
  });

  it("puts nothing in any file once its script is turned down", async (t) => {
    const { mine, press } = await card(t, { shown, answer: "declined" });
    await press("Register");
    assert.deepEqual(askedFor(mine), ["processes.keep"]);
    assert.deepEqual(called(mine, "store.set"), []);
  });

  it("takes its lines out before what the person approved, and not that while a line stays", async (t) => {
    const { mine, press } = await card(t, { shown, hooked: registeredWorld() });
    await press(LEAVE);
    assert.deepEqual(asked(mine), [
      ...LINES.map((mirror) => ({ method: "mirror.drop", args: { mirror, remove: true } })),
      { method: "processes.drop", args: { script: NAME } },
    ]);
    const stays = await card(t, { shown, hooked: registeredWorld(), answer: "declined" });
    await stays.press(LEAVE);
    assert.deepEqual(askedFor(stays.mine), ["mirror.drop"]);
  });

  it("looks for its lines again before it takes it out, and leaves it all while they cannot be told", async (t) => {
    const some = { shown, hooked: registeredWorld() };
    for (const isTold of [true, false]) {
      let isOpen = false;
      const { mine, press } = await card(t, some, {
        answers: (world) => {
          const told = answersOf(world)["mirror.list"] as () => never;
          return { "mirror.list": () => (isOpen && isTold ? told() : refuses("busy")()) };
        },
      });
      isOpen = true;
      await press(LEAVE);
      assert.deepEqual(askedFor(mine), isTold ? [...LINES.map(() => "mirror.drop"), "processes.drop"] : []);
    }
  });

  it("registers and takes out in a distro", async (t) => {
    const here = hookWorld({ known: (hook) => registered(hook, null, WITH_DISTRO) });
    const one = await card(t, { shown, hooked: here });
    await one.press("Register");
    assert.deepEqual(kept(one.mine).map(({ name, place }) => [name, place]), [[THERE, "ubuntu-claude"]]);
    assert.deepEqual(put(one.mine), LINES_THERE);

    const both = hookWorld({ known: (hook) => registered(hook, DISTRO.name, registered(hook, null, WITH_DISTRO)) });
    const other = await card(t, { shown, hooked: both });
    await other.press(LEAVE, 1);
    assert.deepEqual(sent(other.mine, "mirror.drop"), LINES_THERE.map((mirror) => ({ mirror, remove: true })));
    assert.deepEqual(sent(other.mine, "processes.drop"), [{ script: THERE }]);
  });

  it("is the same as registered when Tisty took it over from before", async (t) => {
    const over = (hook: Parameters<typeof registered>[0]) => ({ ...registered(hook, null, GIVEN), approved: new Map(), own: new Map() });
    const { frame } = await card(t, { shown, hooked: hookWorld({ known: over }) });
    await says(frame, "Registered");
    assert.equal(await offered(frame, "Register"), false);
    assert.equal(await offered(frame, LEAVE), true);
  });

  it("says its document changed since, and has the new words approved", async (t) => {
    const { mine, frame, press } = await card(t, { shown, hooked: changedWorld() });
    await says(frame, "Changed since you registered it");
    await press("Register");
    assert.deepEqual(askedFor(mine), ["processes.keep", "mirror.set"]);
  });

  it("says one the person paused is off and where they resume it, and offers no other way", async (t) => {
    const paused = hookWorld({
      known: (hook) => {
        const all = registered(hook, null, GIVEN);
        return { ...all, scripts: new Map([...all.scripts].map(([name, one]) => [name, { ...one, state: "paused" }])) };
      },
    });
    const { frame } = await card(t, { shown, hooked: paused });
    await says(frame, "Paused, so it does not run");
    assert.equal(await offered(frame, "Register"), false);
    assert.equal(await offered(frame, LEAVE), true);
  });

  it("does not say that it is not registered while it may not be told", async (t) => {
    const { frame } = await card(t, { shown }, { without: ["mirror.obeyed"] });
    await says(frame, "It is not known whether it runs here");
    assert.equal(await offered(frame, "Register"), false);
  });

  it("has the person choose in a file that says something else", async (t) => {
    const waits = { review: "clash:hooks", isSure: true };
    const hooked = hookWorld({
      known: (hook) => registered(hook, null, GIVEN, { state: "changed-outside", said: "It changed there", waits }),
    });
    const { mine, frame, press } = await card(t, { shown, hooked });
    await says(frame, "Claude Code · It changed there");
    await press("Register");
    assert.deepEqual(new Set(sent(mine, "reviews.open").map((one) => (one as { review: string }).review)), new Set([waits.review]));
    assert.deepEqual(called(mine, "processes.keep"), []);
  });

  it("says which assistant has no folder, and asks for it once its check is open", async (t) => {
    const hooked = hookWorld({ known: (hook) => registered(hook, null, { ...GIVEN, places: [runnable("claude")] }) });
    const { mine, frame, press } = await card(t, { shown: hookDoc({ given: ["claude"] }), hooked });
    assert.equal(await offered(frame, "Register"), false);
    await press("Verify");
    await says(frame, "Codex · ");
    await press("Register");
    assert.deepEqual(askedFor(mine), ["places.ask"]);
  });

  const DROID = headed({ "hook-agents": ["factory"] });
  const inDroid = (uses: readonly PlaceUse[], droid: Known["droid"] = new Map()) =>
    hookWorld({ fields: DROID, known: { ...GIVEN, places: [runnable("factory", { uses })], droid } });
  const readIn = (files: Readonly<Record<string, unknown>>) => ({
    "files.read": ({ of }: FilesReadArgs) =>
      of.file !== undefined && of.file in files
        ? { content: { form: "data" as const, value: files[of.file] }, next: null, of, print: "p", unchecked: false, veiled: 0 }
        : refuses("missing")(),
  });

  it("looks at the person's own hooks in Droid before it is put there", async (t) => {
    const looked = { answer: "done" as const, items: [runnable("factory", { uses: ["out", "runnable", "read"] })] };
    const { mine, press } = await card(t, { shown, hooked: inDroid(["out", "runnable"]) }, { answers: { ...readIn({}), "places.ask": looked } });
    await press("Register");
    assert.deepEqual(askedFor(mine), ["places.ask", "processes.keep", "mirror.set"]);
    assert.deepEqual((sent(mine, "places.ask")[0] as { uses: string[] }).uses, ["out", "runnable", "read"]);
    assert.deepEqual(put(mine), [lineNamed(NAME, "factory", null)]);
  });

  it("is not put where Droid would stop running the person's own, and says what to do", async (t) => {
    const theirs = { hooks: { PreToolUse: [{ hooks: [{ type: "command", command: "say hi" }] }] } };
    const { mine, frame, press } = await card(t, { shown, hooked: inDroid(["out", "runnable", "read"]) }, { answers: readIn({ "settings.json": theirs }) });
    await says(frame, "has hooks of your own at PreToolUse");
    await press("Register");
    assert.deepEqual(askedFor(mine), []);
  });

  it("is not put in Droid while Agents may not look at the person's own", async (t) => {
    const { mine, frame, press } = await card(t, { shown, hooked: inDroid(["out", "runnable"]) }, { without: ["files.read"] });
    await press("Verify");
    await says(frame, "It is not put here until Agents can check");
    await press("Register");
    assert.deepEqual(askedFor(mine), []);
  });

  it("asks for the new words by itself once the person changes when it runs", async (t) => {
    const before = registeredWorld();
    const answers = (world: { hooked: HookWorld }) => ({
      "docs.setFields": () => {
        const { name, script } = before;
        world.hooked = { ...before, fields: headed({ "hook-agents": ["claude-code", "codex"], "hook-timeout": "30" }), known: (hook) => registered({ ...hook, name, script, trigger: { ...hook.trigger, timeoutSeconds: 10 } }, null, GIVEN) };
        return { answer: "done" as const, things: [], print: null, review: null };
      },
    });
    const { mine, frame, press } = await card(t, { shown, hooked: before }, { answers });
    await press("Change");
    await frame.locator(".ask input[type=number]").fill("30");
    await press("Save");
    assert.deepEqual(askedFor(mine), ["docs.setFields", "processes.keep", "mirror.set"]);
    assert.equal((sent(mine, "processes.keep")[0] as { scripts: { seconds: number }[] }).scripts[0]?.seconds, 30);
  });

  for (const [language, said] of [
    ["en", "Registered, except in "],
    ["es", "Registrado, menos en "],
    ["fr", "Enregistré, sauf dans "],
  ] as const)
    it(`names every assistant that does not run it, however long its name, in ${language}`, async (t) => {
      const homes = ["work", "quite-a-long-name-for-one-folder", "third"].map((home) => `copilot@${home}`);
      for (const missed of [["factory"], homes]) {
        const fields = headed({ "hook-agents": ["claude-code", ...missed] });
        const { frame } = await card(t, { shown, hooked: missing(fields, missed) }, { language });
      await says(frame, said + missed.map(hookAgentNamed).join(", "));
        const spills = () =>
          frame.evaluate(() => {
            const { scrollWidth, clientWidth } = document.documentElement;
            return scrollWidth > clientWidth;
          });
        await becomes(spills, false);
      }
    });

  it("shows its score and opens the details", async (t) => {
    const hooked = registeredWorld();
    const { frame, press } = await card(t, { shown, hooked, activity: activity() });
    await says(frame, "4 of 5");
    assert.ok(!(await text(frame)).includes("Reliability"));
    await press("Details");
    await says(frame, "Reliability");
    await says(frame, "Every call was checked.");
    await press("Hide details");
    await becomes(async () => (await text(frame)).includes("Reliability"), false);
  });
});
