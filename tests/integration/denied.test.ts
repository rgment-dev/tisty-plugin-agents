import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { refuses, tisty } from "../../sdk/simulated.mjs";
import {
  answersOf,
  becomes,
  called,
  card,
  changed,
  count,
  doc,
  eventually,
  factOf,
  hookDoc,
  offered,
  opens,
  outside,
  place,
  places,
  quiet,
  says,
  skillBody,
  skillDoc,
  text,
  type World,
  worldOf,
} from "../agents.ts";
import { ASIDE, ITEM, looked, readShown, readWorld, telling } from "../entries.ts";
import { DISTRO, GIVEN, hookWorld, registeredWorld, WITH_DISTRO } from "../hooked.ts";
import { shown, sidebar, told } from "../sidebar.ts";

const DENIED = "What Tisty says of denied, in the language of the person.";
const no = refuses("denied");
// Either of them lets ui.open be called.
const OPENS = ["ui.open", "history.restore"];
type Card = Awaited<ReturnType<typeof card>>;

const refusedAs = (mine: Card["mine"], method: string, why: string) =>
  eventually(() => called(mine, method).some((one) => one.refused === why), `${method} is refused`);
const refused = (mine: Card["mine"], method: string) => refusedAs(mine, method, "denied");
const alerted = (frame: Card["frame"]) =>
  eventually(
    async () => (await frame.locator("[role=alert]").allTextContents()).join().includes(DENIED),
    "the person is told why",
  );

const ran = () => ({ shown: hookDoc(), hooked: registeredWorld() });
const NOTHING_GIVEN = { ...GIVEN, places: [] };
const fronted = () => ({
  shown: doc({ places: [place({ state: "cannot" })] }),
  body: "---\nagent: global/rule/style.md\n---\n---\npaths: src\n---\nUse tabs\n",
});
const LED = "{home}/.gemini/tisty-rules.md";
const editedOutside = () => ({ shown: doc({ places: [outside()] }), lines: changed });

const writes: readonly (readonly [string, () => Partial<World>, readonly string[]])[] = [
  [
    "mirror.set",
    () => ({ shown: doc({ level: "gemini", name: "tisty-rules.md", places: [place({ path: LED })], isUnled: true }) }),
    ["Put the line back"],
  ],
  ["docs.create", () => ({ shown: doc({ given: ["codex"] }) }), ["Copy to Codex's rule"]],
  ["reviews.open", editedOutside, ["Discard"]],
  [
    "docs.setFields",
    () => ({ shown: skillDoc({ level: "shared" }) }),
    ["Give it to all", "Save"],
  ],
  [
    "mirror.drop",
    () => ({ shown: skillDoc({ here: "applied" }) }),
    ["Take it out of this computer"],
  ],
  ["processes.keep", () => ({ shown: hookDoc() }), ["Register"]],
  ["mirror.set", () => ({ shown: hookDoc() }), ["Register"]],
  ["store.set", () => ({ shown: hookDoc() }), ["Register"]],
  ["places.ask", () => ({ shown: hookDoc(), hooked: hookWorld({ known: NOTHING_GIVEN }) }), ["Register"]],
  ["mirror.drop", ran, ["Take it out of the agents"]],
  ["processes.drop", ran, ["Take it out of the agents"]],
  ["processes.run", ran, ["Verify", "Try it once"]],
];

describe("what Tisty refuses on the card", () => {
  for (const [method, over, presses] of writes)
    it(`says why when ${method} is denied`, async (t) => {
      const { mine, frame, press } = await card(t, over(), { answers: { [method]: no } });
      for (const name of presses) await press(name);
      await refused(mine, method);
      await alerted(frame);
    });

  for (const [method, label, said, known] of [
    ["files.setAside", "Take out Claude Code's entry", { items: [ITEM] }],
    ["files.putBack", "Put it back", { out: [ASIDE] }],
    ["files.forgetAside", "No, leave it without this script", { out: [ASIDE] }, looked],
  ] as const)
    it(`says why when ${method} is denied`, async (t) => {
      const world = { shown: hookDoc(), hooked: readWorld(known && { known }) };
      const { mine, frame, press } = await card(t, world, { answers: () => ({ ...telling(() => said)(), [method]: no }) });
      await press(label);
      await refused(mine, method);
      await alerted(frame);
    });

  for (const [method, permission] of [
    ["docs.get", "docs.read"],
  ] as const)
    it(`says only why it could not be read without ${permission}`, async (t) => {
      const { mine, frame } = await card(t, {}, { without: [permission] });
      await refused(mine, method);
      await says(frame, DENIED);
      assert.equal(await count(frame, "dl"), 0);
    });

  it("says why when its files cannot be told, and shows the rest", async (t) => {
    const { mine, frame } = await card(t, {}, { answers: { "mirror.list": refuses("busy") } });
    await refusedAs(mine, "mirror.list", "busy");
    await says(frame, "What Tisty says of busy, in the language of the person.");
    assert.ok((await count(frame, "dl")) > 0);
  });

  it("says nothing of how a hook runs without processes.keep", async (t) => {
    const { mine, frame } = await card(t, ran(), { without: ["processes.keep"] });
    assert.deepEqual(called(mine, "processes.list"), []);
    assert.equal(await count(frame, "[role=alert]"), 0);
    assert.equal(await factOf(frame, "This computer"), null);
    assert.equal(await offered(frame, "Verify"), false);
  });

  it("says how a hook runs when it cannot be told whether its program is here", async (t) => {
    const shown = { shown: hookDoc({ name: "guard.py" }), hooked: hookWorld({ name: "guard.py" }) };
    const { mine, frame } = await card(t, shown, { answers: { "device.findPrograms": no } });
    await refused(mine, "device.findPrograms");
    assert.match((await factOf(frame, "This computer")) ?? "", /^Not registered here/);
  });

  it("says how a hook runs when what was taken out for it may not be told", async (t) => {
    const { mine, frame } = await card(t, readShown(), { answers: { "files.listAside": no } });
    await refused(mine, "files.listAside");
    assert.match((await factOf(frame, "This computer")) ?? "", /^Registered/);
  });

  const TO_ALLOW = "Agents has no permission to see how much this is used";

  it("shows a skill without its use, and what to allow, when the figures are denied", async (t) => {
    const { mine, frame } = await card(
      t,
      { shown: skillDoc(), body: skillBody() },
      { answers: { "activity.get": no } },
    );
    await refused(mine, "activity.get");
    assert.match((await factOf(frame, "Use")) ?? "", new RegExp(TO_ALLOW));
    assert.ok(await factOf(frame, "For whom"));
    assert.equal(await count(frame, "[role=alert]"), 0);
  });

  it("shows a hook without its figures, and what to allow, when they are denied", async (t) => {
    const { mine, frame } = await card(t, ran(), { answers: { "activity.get": no } });
    await refused(mine, "activity.get");
    await says(frame, TO_ALLOW);
    assert.equal(await count(frame, ".score .grade"), 0);
    assert.equal(await offered(frame, "Verify"), true);
  });

  it("says what to allow for the figures without activity.read, and asks for none", async (t) => {
    const without = ["activity.read"];
    for (const over of [ran(), { shown: skillDoc(), body: skillBody() }]) {
      const { mine, frame } = await card(t, over, { without });
      assert.deepEqual(called(mine, "activity.get"), []);
      await says(frame, TO_ALLOW);
    }
  });

  it("says nothing to allow when it only could not count them", async (t) => {
    const { frame } = await card(t, ran(), { answers: { "activity.get": refuses("busy") } });
    assert.equal(await offered(frame, "Verify"), true);
    assert.ok(!(await text(frame)).includes(TO_ALLOW));
  });

  it("says why there is nothing to compare when the difference is denied", async (t) => {
    const { mine, frame } = await card(t, editedOutside(), {
      answers: { "history.compare": no },
    });
    await refused(mine, "history.compare");
    await says(frame, DENIED);
  });

  it("says why a kept copy cannot be read", async (t) => {
    const copies = [{ copy: 1, bytes: 1, pinned: false, savedAt: null }];
    const { mine, frame, press } = await card(
      t,
      { shown: doc({ places: [place({ copies })] }) },
      { answers: { "history.get": no } },
    );
    await press("See");
    await frame.locator("li").getByRole("button", { name: "See", exact: true }).click();
    await refused(mine, "history.get");
    await alerted(frame);
    assert.equal(await count(frame, "li pre"), 0);
  });

  it("shows the choices for a skill without what each would write", async (t) => {
    const { mine, frame, press } = await card(
      t,
      { shown: skillDoc() },
      { answers: { "places.list": no } },
    );
    await press("Change");
    await refused(mine, "places.list");
    assert.equal(await offered(frame, "Save"), true);
    assert.equal(await count(frame, ".plan"), 0);
    assert.ok(!(await text(frame)).includes("Written: a new copy"));
  });

  it("shows a hook on this computer alone when the distros are denied", async (t) => {
    const over = { shown: hookDoc(), hooked: registeredWorld({ known: WITH_DISTRO }) };
    const { mine, frame } = await card(t, over, { answers: { "platform.listWsl": no } });
    await refused(mine, "platform.listWsl");
    assert.equal(await frame.getByRole("button", { name: "Verify", exact: true }).count(), 1);
    assert.ok(!(await text(frame)).includes(DISTRO.name));
  });

  it("copies a rule for Cursor, and says so", async (t) => {
    const { mine, frame, press } = await card(t, { shown: doc({ given: ["cursor"] }) });
    await press("Copy for Cursor");
    assert.deepEqual(
      called(mine, "ui.copy").map((one) => [one.args, one.refused]),
      [[{ text: "Use tabs" }, null]],
    );
    await says(frame, "Copied. Paste it in Cursor");
  });

  it("says why the words of a rule could not be copied", async (t) => {
    const { mine, frame, press } = await card(t, fronted(), { answers: { "ui.copy": no } });
    await press("Copy its text");
    await refused(mine, "ui.copy");
    await alerted(frame);
    assert.equal(await count(frame, ".copying [role=status]"), 0);
  });

  it("says why neither a path nor a menu could be had without ui.cards", async (t) => {
    const without = ["ui.cards"];
    const mine = await tisty(t, {
      without,
      answers: { ...answersOf(worldOf({ shown: skillDoc() })) },
    });
    const frame = await opens(mine, "card.html");
    await refused(mine, "card.resize");
    await frame.getByRole("button", { name: "Copy the path" }).first().click();
    await refused(mine, "card.copyPath");
    await alerted(frame);
    await frame.getByRole("button", { name: "More for this copy" }).first().click();
    await refused(mine, "card.openMenu");
    await quiet(mine);
    await alerted(frame);
  });
});

const onceNo = <T>(then: () => T) => {
  let asked = false;
  return (): T => {
    if (asked) return then();
    asked = true;
    return no();
  };
};
const unalerted = (frame: Card["frame"]) =>
  eventually(
    async () => !(await frame.locator("[role=alert]").allTextContents()).join().includes(DENIED),
    "what was refused before is no longer said",
  );

describe("what was refused before", () => {
  it("is no longer said once a kept copy is read", async (t) => {
    const copies = [{ copy: 1, bytes: 1, pinned: false, savedAt: null }];
    const of = { place: "claude", file: "CLAUDE.md", version: "1" };
    const read = () => ({ of, text: "the whole file", print: "p", veiled: 0, next: null });
    const { frame, press } = await card(
      t,
      { shown: doc({ places: [place({ copies })] }) },
      { answers: { "history.get": onceNo(read) } },
    );
    await press("See");
    const see = frame.locator("li").getByRole("button", { name: "See", exact: true });
    await see.click();
    await alerted(frame);
    await see.click();
    await unalerted(frame);
  });

  for (const [method, shown, name] of [
    ["ui.copy", fronted, "Copy its text"],
    ["card.copyPath", () => ({ shown: skillDoc() }), "Copy the path"],
    ["card.openMenu", () => ({ shown: skillDoc() }), "More for this copy"],
  ] as const)
    it(`is no longer said once ${method} works`, async (t) => {
      const answers = { [method]: onceNo(() => null) };
      const { frame, press } = await card(t, shown(), { answers });
      await press(name);
      await alerted(frame);
      await press(name);
      await unalerted(frame);
    });

  it("is no longer said once they try again", async (t) => {
    let isShut = false;
    const answers = { "places.list": () => (isShut ? no() : places()), "card.copyPath": no };
    const shown = skillDoc({ level: "shared" });
    const { frame, press } = await card(t, { shown }, { answers });
    const refusals = () => frame.locator("p.trouble").count();
    isShut = true;
    await press("Give it to all");
    isShut = false;
    await press("Copy the path");
    await eventually(async () => (await refusals()) === 1, "the path is refused");
    await press("Try again");
    await eventually(async () => (await refusals()) === 0, "the refusal is no longer said");
  });
});

describe("what Tisty refuses behind the sidebar", () => {
  it("draws no rows of its own without docs.read", async (t) => {
    const { mine } = await sidebar(t, { without: ["docs.read"] });
    await refused(mine, "docs.listFolders");
    assert.equal(shown(mine), 0);
  });

  const OWN = { kind: "action", id: "tisty-own" };

  it("only leaves out how what Tisty has of its own stands when it may not be told", async (t) => {
    const { mine } = await sidebar(t, { answers: { "settings.check": no } });
    await refused(mine, "settings.check");
    assert.equal(shown(mine), 1);
    assert.ok(JSON.stringify(told(mine)[0]).includes(JSON.stringify(OWN)));
  });

  it("does not ask how that stands without settings.state", async (t) => {
    const { mine } = await sidebar(t, { without: ["settings.state"] });
    assert.deepEqual(called(mine, "settings.check"), []);
    assert.ok(JSON.stringify(told(mine)[0]).includes(JSON.stringify(OWN)));
  });

  for (const [method, permission] of [
    ["docs.list", "docs.read"],
    ["docs.listFolders", "docs.read"],
  ] as const)
    it(`draws no rows of its own when ${method} is denied for ${permission}`, async (t) => {
      const { mine } = await sidebar(t, { answers: { [method]: no } });
      await refused(mine, method);
      assert.equal(shown(mine), 0);
    });

  it("still draws a hook of which Tisty does not tell where it runs", async (t) => {
    for (const method of ["processes.list", "store.getAll"]) {
      const { mine } = await sidebar(t, { answers: { [method]: no } });
      await refused(mine, method);
      assert.match(JSON.stringify(told(mine)[0]), /"id":"guard","state":"hook-failed"/);
    }
  });

  it("tells Tisty rule-new was not done without docs.add", async (t) => {
    const { mine, run } = await sidebar(t, { without: ["docs.add"] });
    assert.equal((await run("rule-new")).ok, false);
    await refused(mine, "docs.create");
    await becomes(() => called(mine, "ui.open").filter((one) => one.refused === null), []);
  });

  for (const command of ["skill-new", "skill-new-here", "hook-new"])
    it(`tells Tisty ${command} was not done without ui.open`, async (t) => {
      const { mine, run } = await sidebar(t, { without: OPENS });
      assert.equal((await run(command)).ok, false);
      await refused(mine, "ui.open");
    });

  it("says rule-new was done though what it made cannot be opened without ui.open", async (t) => {
    const { mine, run } = await sidebar(t, { without: OPENS });
    const said = await run("rule-new");
    assert.equal(said.ok, true);
    await refused(mine, "ui.open");
    await becomes(() => shown(mine), 2);
  });
});
