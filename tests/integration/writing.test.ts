import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { Refusal } from "tisty-api";
import { refuses } from "../../sdk/simulated.mjs";
import type { Whole } from "../../src/core/hook-links.ts";
import { DISTRO, hookWorld, registered, WITH_DISTRO } from "../hooked.ts";
import { es } from "../../src/words/es.ts";
import {
  button,
  card,
  changed,
  clashOf,
  count,
  doc,
  hookDoc,
  offered,
  outside,
  place,
  saying,
  says,
  sent,
  skillDoc,
} from "../agents.ts";

const WRITERS = [
  "Approve the change",
  "Discard",
  "Put the line back",
  "Copy to Codex's rule",
  "Change",
  "Give it to all",
  "Take it out of this computer",
  "Register",
  "Take it out of the agents",
];
const NO_WRITING = ["processes.keep", "docs.add", "docs.organize", "mirror.out", "mirror.in"];
const HIDDEN = [
  ["locked", { locked: true }],
  ["without the permissions", { without: NO_WRITING }],
] as const;

const LOCKED_RULE = ["Put the line back", "Copy to Codex's rule"];
const LOCKED_HOOK = ["Register", "Take it out of the agents"];

const offers = async (frame: Frame) => {
  const all = [];
  for (const name of WRITERS) if (await offered(frame, name)) all.push(name);
  return all;
};
const rule = () => ({
  shown: doc({
    given: ["claude", "codex"],
    places: [outside(), place({ path: "{home}/.gemini/shared-style.md" })],
    isUnled: true,
  }),
  lines: changed,
});

/** What leaves the page in the same task as a click on the button, before anything is waited for. */
const sentWithTheClick = (frame: Frame, name: string) =>
  frame.evaluate(async (wanted) => {
    const TICKS = 20;
    const posted: string[] = [];
    const post = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (this: MessagePort, message: string) {
      posted.push(message);
      post.call(this, message);
    };
    [...document.querySelectorAll("button")].find((one) => one.textContent === wanted)?.click();
    for (let tick = 0; tick < TICKS; tick += 1) await null;
    MessagePort.prototype.postMessage = post;
    return posted.map((one) => JSON.parse(one) as { method?: string; params?: unknown });
  }, name);

describe("what writes", () => {
  const ON_RULE = { locked: LOCKED_RULE, "without the permissions": [] };
  for (const [how, over] of HIDDEN)
    it(`offers on a rule ${how} only what leaves it as it is`, async (t) => {
      const { frame } = await card(t, rule(), over);
      assert.deepEqual(await offers(frame), ON_RULE[how]);
      assert.equal(await offered(frame, "Copy the path"), true);
    });

  it("is all there on a rule that may be written", async (t) => {
    const { frame } = await card(t, rule());
    await says(frame, "What changes:");
    assert.deepEqual(await offers(frame), WRITERS.slice(0, 4));
  });

  for (const [how, over] of HIDDEN)
    it(`is hidden on a skill ${how}`, async (t) => {
      const shown = skillDoc({ level: "shared", here: "applied" });
      const { frame } = await card(t, { shown }, over);
      assert.deepEqual(await offers(frame), []);
    });

  // Without processes.keep Tisty does not tell where it runs, so there is nothing to verify.
  const CHECKS = { locked: 2, "without the permissions": 0 };
  const ON_HOOK = { locked: LOCKED_HOOK, "without the permissions": [] };
  for (const [how, over] of HIDDEN)
    it(`offers on a hook ${how} only what leaves it as it is`, async (t) => {
      const before = (hook: Whole) => ({ ...hook, script: "exit 1\n" });
      const hooked = hookWorld({
        known: (hook) => registered(before(hook), DISTRO.name, registered(before(hook), null, WITH_DISTRO)),
      });
      const { frame } = await card(t, { shown: hookDoc(), hooked }, over);
      assert.deepEqual(await offers(frame), ON_HOOK[how]);
      assert.equal(await button(frame, "Verify").count(), CHECKS[how]);
    });

  it("registers a locked hook and tries it once", async (t) => {
    const { mine, frame, press } = await card(t, { shown: hookDoc() }, { locked: true });
    await press("Register");
    assert.equal(sent(mine, "processes.keep").length, 1);
    await press("Verify");
    assert.equal(await offered(frame, "Try it once"), true);
  });

  it("asks within the click itself, with nothing awaited first", async (t) => {
    const { frame } = await card(t, { shown: doc({ places: [outside()] }) });
    const posted = await sentWithTheClick(frame, "Discard");
    assert.deepEqual(posted.find((one) => one.method === "reviews.open")?.params, {
      review: clashOf("{home}/.claude/rules/style.md"),
      suggest: "leave",
    });
  });

  const refusals: readonly (readonly [string, string, Refusal, string | null, string])[] = [
    ["en", "Error: locked", "locked", "This document is locked", "This document is locked"],
    ["es", "Error: timeout", "timeout", null, es.whyLate],
    ["es", "Error: agents-off", "agents-off", "Activa Agentes primero", "Activa Agentes primero"],
    ["en", "Error: odd", "failed", null, "It could not be done, and nothing changed"],
    ["es", "Error: odd", "failed", null, es.whyLost],
  ];
  for (const [language, named, why, said, expected] of refusals)
    it(`tells a refusal in ${language}: ${named}`, async (t) => {
      const { frame, press } = await card(
        t,
        { shown: doc({ places: [outside()] }) },
        { language, answers: { "reviews.open": refuses(why) } },
      );
      await saying(frame, said);
      await press(language === "es" ? es.agentDiscardChange : "Discard");
      assert.ok(await count(frame, "p[role=alert]"));
      const alerts = await frame.locator("p[role=alert]").allTextContents();
      assert.ok(alerts.join().includes(expected), alerts.join());
    });
});
