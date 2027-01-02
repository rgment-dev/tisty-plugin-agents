import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DocRead } from "tisty-api";
import { DISTRO, GIVEN, hookWorld, runnable, WITH_DISTRO } from "../hooked.ts";
import { refuses } from "../../sdk/simulated.mjs";
import {
  docOf,
  asked,
  button,
  card,
  count,
  eventually,
  hookDoc,
  offered,
  says,
  sent,
  text,
  turnedDown,
  type World,
  UNASKED,
} from "../agents.ts";

const TRIED = {
  code: 2,
  error: { text: "no rm", cut: false },
  timedOut: false,
  tookMs: 41,
  output: null,
  veiled: 0,
};
const shown = hookDoc();
const RUN = {
  name: "guard.sh",
  script: "exit 0\n",
  input: JSON.stringify({
    session_id: "tisty-try",
    hook_event_name: "PreToolUse",
    tool_name: "Bash",
    tool_input: { command: "echo hello", file_path: "notes.md" },
  }),
  vars: { TISTY_HOOK_EVENT: "before-tool", TISTY_HOOK_AGENT: "claude-code" },
  timeoutMs: 10_000,
};
const IN_DISTRO = { hooked: hookWorld({ known: WITH_DISTRO }), shown };
const NO_PLACE = { ...WITH_DISTRO, places: GIVEN.places };
const STATUS = "dd [role=status]";

describe("trying a hook once", () => {
  it("runs it from its details and tells how it ended", async (t) => {
    const { mine, frame, press } = await card(t, { shown, ran: TRIED });
    assert.equal(await offered(frame, "Try it once"), false);
    await press("Verify");
    await press("Try it once");
    assert.deepEqual(asked(mine), [{ method: "processes.run", args: RUN }]);
    await says(frame, "It ended with 2: it stops the call · 41 ms");
    await says(frame, "no rm");
  });

  it("shows no room for an error the script did not write", async (t) => {
    const ran = { ...TRIED, error: { text: "", cut: false } };
    const { frame, press } = await card(t, { shown, ran });
    await press("Verify");
    await press("Try it once");
    assert.equal(await count(frame, STATUS), 1);
    assert.equal(await count(frame, `${STATUS} pre`), 0);
  });

  for (const [cut, said] of [
    [true, "no rm"],
    [true, ""],
    [false, "no rm"],
  ] as const)
    it(`says there is more than it shows only when it was cut (${cut}, «${said}»)`, async (t) => {
      const ran = { ...TRIED, error: { text: said, cut } };
      const { frame, press } = await card(t, { shown, ran });
      await press("Verify");
      await press("Try it once");
      assert.equal(await count(frame, STATUS), 1);
      assert.equal((await text(frame)).includes("It wrote more than is shown here."), cut);
    });

  it("tells nothing of a try the person declined", async (t) => {
    const run = async () => ({ ...TRIED, ...(await turnedDown()) });
    const { frame, press } = await card(t, { shown }, { answers: { "processes.run": run } });
    await press("Verify");
    await press("Try it once");
    await eventually(() => button(frame, "Try it once").isEnabled(), "it ends");
    assert.equal(await count(frame, STATUS), 0);
    assert.equal(await count(frame, "[role=alert]"), 0);
  });

  it("says that Tisty no longer asks for one they already declined", async (t) => {
    const { frame, press } = await card(t, { shown, answer: "declined" });
    await press("Verify");
    await press("Try it once");
    assert.equal(await count(frame, STATUS), 0);
    assert.match(await frame.locator("p[role=alert]").innerText(), UNASKED);
  });

  for (const [answer, told] of [
    ["done", 1],
    ["declined", 0],
  ] as const)
    it(`tells of a try answered ${answer} before the card is read again`, async (t) => {
      let hold = false;
      let release = () => {};
      const answers = (world: World) => ({
        "processes.run": async () => ({
          ...TRIED,
          ...(answer === "done" ? { answer } : await turnedDown()),
        }),
        "docs.get": () =>
          hold
            ? new Promise<DocRead>((done) => {
                release = () => done(docOf(world));
              })
            : docOf(world),
      });
      const { mine, frame, press } = await card(t, { shown }, { answers });
      await press("Verify");
      const reads = sent(mine, "docs.get").length;
      hold = true;
      await press("Try it once");
      await eventually(() => sent(mine, "docs.get").length > reads, "the card is being read");
      assert.equal(await button(frame, "Try it once").isDisabled(), true);
      assert.equal(await count(frame, STATUS), told);
      release();
      await eventually(() => button(frame, "Try it once").isEnabled(), "the card is read");
      assert.equal(await count(frame, STATUS), told);
    });

  it("runs in the distro its details are of", async (t) => {
    const { mine, frame, press } = await card(t, { ...IN_DISTRO, ran: TRIED });
    await press("Verify", 1);
    await press("Try it once");
    assert.deepEqual(asked(mine), [{ method: "processes.run", args: { ...RUN, place: "ubuntu-claude" } }]);
    await says(frame, "It ended with 2");
  });

  it("asks first for a folder of a distro they gave none of", async (t) => {
    const gave = { answer: "done", items: [runnable("claude", { place: "theirs", distro: DISTRO.name })] } as const;
    const { mine, press } = await card(
      t,
      { ...IN_DISTRO, hooked: hookWorld({ known: NO_PLACE }) },
      { answers: { "places.ask": gave } },
    );
    await press("Verify", 1);
    await press("Try it once");
    assert.deepEqual(asked(mine).map(({ method, args }) => [method, args.distros]), [["places.ask", true], ["processes.run", undefined]]);
    assert.deepEqual(sent(mine, "processes.run"), [{ ...RUN, place: "theirs" }]);
  });

  it("runs nothing in a distro they gave no folder of", async (t) => {
    const ask = async () => ({ ...(await turnedDown()), items: [] });
    const { mine, frame, press } = await card(
      t,
      { ...IN_DISTRO, hooked: hookWorld({ known: NO_PLACE }) },
      { answers: { "places.ask": ask } },
    );
    await press("Verify", 1);
    await press("Try it once");
    await eventually(() => button(frame, "Try it once").isEnabled(), "it ends");
    assert.deepEqual(sent(mine, "processes.run"), []);
    assert.equal(await count(frame, "[role=alert]"), 0);
  });

  for (const [at, where] of [
    [0, "on this computer"],
    [1, "in Ubuntu"],
  ] as const)
    it(`says which kind of script nothing ${where} runs`, async (t) => {
      const { frame, press } = await card(t, IN_DISTRO, { answers: { "processes.run": refuses("missing") } });
      await press("Verify", at);
      await press("Try it once");
      await says(frame, `Nothing ${where} runs a .sh script`);
      assert.equal(await count(frame, "[role=alert]"), 0);
    });

  it("tells any other thing that kept it from running", async (t) => {
    const { frame, press } = await card(t, { shown }, { answers: { "processes.run": refuses("unfit") } });
    await press("Verify");
    await press("Try it once");
    await eventually(async () => (await count(frame, "[role=alert]")) === 1, "it is told");
    assert.equal(await count(frame, STATUS), 0);
  });

  it("is not offered when the person turned it off", async (t) => {
    const { frame, press } = await card(t, { shown }, { without: ["processes.run"] });
    await press("Verify");
    assert.equal(await offered(frame, "Try it once"), false);
  });
});

describe("a program that is not here", () => {
  const PY = { shown: hookDoc({ name: "guard.py" }), hooked: hookWorld({ name: "guard.py" }) };
  const LACKING = "This computer has no program for .py scripts";
  const NONE = (args: { names: readonly string[] }) => ({
    items: args.names.map((name) => ({ name, found: false })),
    next: null,
  });

  it("is told before the hook is registered", async (t) => {
    const { mine, frame } = await card(t, PY, { answers: { "device.findPrograms": NONE } });
    await says(frame, LACKING);
    assert.deepEqual(sent(mine, "device.findPrograms")[0], { names: ["py", "python", "python3"] });
  });

  it("is not told while one of them is", async (t) => {
    const { frame } = await card(t, PY);
    assert.equal((await text(frame)).includes(LACKING), false);
  });

  for (const how of [{ without: ["device.programs"] }, { answers: { "device.findPrograms": refuses("failed") } }])
    it(`is not told when it cannot be known (${Object.keys(how)[0]})`, async (t) => {
      const { frame } = await card(t, PY, how);
      await says(frame, "Not registered here");
      assert.equal((await text(frame)).includes(LACKING), false);
    });
});
