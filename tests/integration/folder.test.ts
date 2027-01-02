import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import {
  activityBy,
  becomes,
  button,
  called,
  count,
  offered,
  quiet,
  row,
  says,
  given,
  gives,
  sent,
  skillActivity,
  state,
  text,
} from "../agents.ts";
import { SYNCED_PLACES } from "../../src/core/suggested.ts";
import { alerted, no } from "../answered.ts";
import {
  CHECKED,
  FOLDERS,
  folderPage,
  holding,
  paper,
  skillRow,
} from "../folder.ts";

const texts = (frame: Frame, selector: string) => frame.locator(selector).allTextContents();
const shelves = (frame: Frame) => texts(frame, ".shelf h2");
const named = (frame: Frame) => texts(frame, ".papers .named");
const checked = (over: object) => ({ "agents.check": { ...CHECKED, ...over } });
const SYNC_ROWS = ["Claude", "Codex"];

describe("how far the folder has come", () => {
  it("offers only to bring the files before there is a folder", async (t) => {
    const { mine, frame, press } = await folderPage(t, {
      ...checked({ folder: null, consented: false }),
      ...gives("claude"),
    });
    await says(frame, "Your agents, in one place");
    for (const name of ["New skill", "New hook", "Look again", "Stop syncing", "Sync"])
      assert.equal(await offered(frame, name), false, name);
    assert.deepEqual(await shelves(frame), []);
    assert.deepEqual(called(mine, "docs.list"), []);
    await press("Bring");
    assert.equal(called(mine, "places.ask").length, 1);
    assert.equal(called(mine, "mirror.set").length, 1);
  });

  it("resumes what was paused when the files are brought with no folder left", async (t) => {
    const over = checked({ folder: null, consented: true, allOn: false });
    const { mine, press } = await folderPage(t, { ...over, ...gives("claude") });
    await press("Bring");
    assert.equal(called(mine, "mirror.set").length, 1);
    assert.deepEqual(called(mine, "mirror.run"), []);
  });

  it("says it does not sync once brought, and offers to start", async (t) => {
    const over = checked({ consented: true, allOn: false });
    const { mine, frame, press } = await folderPage(t, { ...over, ...gives("claude") });
    await says(frame, "Not synced with your agents");
    assert.ok(!(await text(frame)).includes("Your agents, in one place"));
    assert.equal(await count(frame, "dl .fact"), 1);
    for (const name of ["New skill", "New hook"]) assert.equal(await offered(frame, name), true, name);
    assert.equal(await offered(frame, "Look again"), true);
    await press("Sync");
    assert.equal(called(mine, "mirror.set").length, 1);
  });

  it("says which assistants it keeps up, when it syncs", async (t) => {
    const { frame } = await folderPage(t);
    await says(frame, "Files of your agents on this computer");
    assert.deepEqual(await texts(frame, "dl dt"), ["Files of your agents on this computer", ...SYNC_ROWS, ""]);
    assert.deepEqual(await texts(frame, "dl dd > span"), ["Kept up to date", "Paused"]);
    assert.equal(await offered(frame, "Sync"), false);
  });

  it("has another assistant's folder given, and offers it no more once all are", async (t) => {
    const { mine, press } = await folderPage(t, gives("codex"));
    await press("Add another agent");
    const mirrors = (sent(mine, "mirror.set")[0] as { mirrors: readonly { to: readonly { place: string }[] }[] }).mirrors;
    assert.deepEqual([...new Set(mirrors.flatMap(({ to }) => to.map(({ place }) => place)))], ["codex"]);
    const all = await folderPage(t, { "places.list": { items: SYNCED_PLACES.map((one) => given(one.place)), next: null } });
    assert.equal(await offered(all.frame, "Add another agent"), false);
    const shut = await folderPage(t, {}, { without: ["mirror.out"] });
    assert.equal(await offered(shut.frame, "Add another agent"), false);
  });

  it("says how much the folder holds, or that it holds nothing", async (t) => {
    const full = await folderPage(t);
    await says(full.frame, "1 folder · 1 paper in all");
    const empty = await folderPage(t, holding([], []));
    await says(empty.frame, "nothing in here yet");
  });
});

const turns = [
  ["Stop syncing", "mirror.pause", { paused: true }],
  ["Pause Claude", "mirror.pause", { paused: true, place: "claude" }],
  ["Look again", "agents.openImport", { again: true }],
] as const;

describe("sync from the page", () => {
  for (const [name, method, args] of turns) {
    it(`asks ${method} with «${name}»`, async (t) => {
      const { mine, press } = await folderPage(t);
      await press(name);
      assert.deepEqual(sent(mine, method), [args]);
    });

    it(`says why «${name}» was denied`, async (t) => {
      const { mine, frame, press } = await folderPage(t, { [method]: no });
      await press(name);
      assert.equal(called(mine, method)[0]?.refused, "denied");
      await alerted(frame, "main");
      assert.equal(await button(frame, name).isEnabled(), true);
    });
  }
});


const many = (length: number) => {
  const ids = Array.from({ length }, (_, at) => `rule-${String(at).padStart(2, "0")}`);
  return holding(
    ids.map((id) => row(id)),
    ids.map((id) => paper(id, "all")),
  );
};

describe("looking again", () => {
  const news = (fresh: number) => ({
    "agents.getWaiting": { files: ["a", "b", "c"], fresh, memories: [] },
  });

  it("says how many files are new, and nothing when none is", async (t) => {
    const { frame } = await folderPage(t, news(2));
    assert.equal(await frame.locator("header .count").textContent(), "2 new");
    const none = await folderPage(t, news(0));
    assert.equal(await count(none.frame, "header .count"), 0);
  });

  it("only keeps the files up where it may not bring any", async (t) => {
    const { mine, press } = await folderPage(t, news(0), { without: ["agents.import"] });
    await press("Look again");
    assert.equal(called(mine, "places.ask").length, 1);
    assert.deepEqual(sent(mine, "agents.openImport"), []);
  });
});

describe("the shelves", () => {
  it("go the one for all first, then this computer's, with their documents", async (t) => {
    const rows = [row("mine", { label: "Mine" }), row("all", { label: "All" })];
    const docs = [paper("mine", "claude"), paper("all", "all")];
    const { frame } = await folderPage(t, holding(rows, docs));
    assert.deepEqual(await shelves(frame), ["All your computers", "This computer"]);
    assert.deepEqual(await named(frame), ["All", "Mine"]);
    await says(frame, "in Claude");
  });

  it("shows twelve, and the rest on asking, and shuts again", async (t) => {
    const { frame, press } = await folderPage(t, many(14));
    assert.equal(await count(frame, ".papers li"), 12);
    await press("…and 2 more");
    assert.equal(await count(frame, ".papers li"), 14);
    await press("Show fewer");
    assert.equal(await count(frame, ".papers li"), 12);
    assert.equal(await offered(frame, "…and 2 more"), true);
  });

  it("offers no more with twelve", async (t) => {
    const { frame } = await folderPage(t, many(12));
    assert.equal(await count(frame, ".papers li"), 12);
    assert.ok(!(await text(frame)).includes("more"));
  });

  it("says memory was not brought, with a way to bring it where allowed", async (t) => {
    const waits = { "agents.getWaiting": { files: [], fresh: 0, memories: ["claude"] } };
    const { mine, frame, press } = await folderPage(t, waits);
    await says(frame, "memory not brought in");
    await press("Bring another file");
    assert.deepEqual(sent(mine, "agents.openImport"), [{}]);
    const shut = await folderPage(t, waits, { without: ["agents.import"] });
    await says(shut.frame, "memory not brought in");
    assert.equal(await offered(shut.frame, "Bring another file"), false);
  });

  it("opens a document", async (t) => {
    const { mine, frame } = await folderPage(t);
    await frame.locator(".papers button").click();
    await quiet(mine);
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "style" }]);
  });

  it("says why a document did not open", async (t) => {
    const { mine, frame } = await folderPage(t, { "ui.open": no });
    await frame.locator(".papers button").click();
    await quiet(mine);
    assert.equal(called(mine, "ui.open")[0]?.refused, "denied");
    await alerted(frame, "main");
  });
});

const used = {
  ...holding(
    [skillRow("idle", { everyone: false }), skillRow("busy", { everyone: false }), skillRow("shared")],
    [paper("idle", "claude"), paper("busy", "claude"), paper("shared", "all")],
  ),
  "activity.get": activityBy((doc) => skillActivity(doc === "busy" ? 4 : 0)),
};

describe("skills nobody used", () => {
  it("are listed apart, and open", async (t) => {
    const { mine, frame } = await folderPage(t, used);
    await says(frame, "1 skill not used in 30 days");
    assert.deepEqual(await texts(frame, ".idle button"), ["idle"]);
    await frame.locator(".idle button").click();
    await quiet(mine);
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "idle" }]);
  });

  it("are on screen when the page opens at them", async (t) => {
    const ids = Array.from({ length: 12 }, (_, at) => `s${at}`);
    const long = {
      ...used,
      ...holding(
        [skillRow("idle", { everyone: false }), ...ids.map((id) => row(id))],
        [paper("idle", "claude"), ...ids.map((id) => paper(id, "all"))],
      ),
    };
    const { frame } = await folderPage(t, long, { open: "idle" });
    assert.equal(await count(frame, "dialog[open]"), 0);
    const seen = () =>
      frame.locator("#idle").evaluate((one) => {
        const { top, bottom } = one.getBoundingClientRect();
        return top >= 0 && bottom <= window.innerHeight;
      });
    await becomes(seen, true);
  });

  it("are not listed when the figures are denied", async (t) => {
    const { mine, frame } = await folderPage(t, { ...used, "activity.get": no });
    assert.equal(called(mine, "activity.get")[0]?.refused, "denied");
    assert.equal(await count(frame, ".idle"), 0);
  });
});

describe("a page that cannot be read", () => {
  for (const method of ["agents.check", "agents.list", "docs.listFolders", "docs.list"] as const)
    it(`says why when ${method} is denied, and tries again`, async (t) => {
      let shut = true;
      const then = {
        "agents.check": CHECKED,
        "agents.list": { items: [], next: null },
        "docs.listFolders": { items: FOLDERS, next: null },
        "docs.list": { items: [], apart: [], next: null },
      }[method];
      const { mine, frame, press } = await folderPage(t, {
        [method]: () => (shut ? no() : then),
      });
      assert.equal(called(mine, method)[0]?.refused, "denied");
      await alerted(frame);
      assert.equal(await count(frame, "main"), 0);
      shut = false;
      await press("Try again");
      await becomes(() => count(frame, "main"), 1);
      assert.equal(await count(frame, "[role=alert]"), 0);
    });

  it("reads anew what it shows when Tisty says the folder changed", async (t) => {
    let held = state({ home: "home" });
    const { frame, askedToOpen } = await folderPage(t, { "agents.check": () => held });
    await says(frame, "Files of your agents on this computer");
    held = state({ folder: null, consented: false });
    await askedToOpen(null);
    await says(frame, "Your agents, in one place");
  });

  it("stops saying it could not be read once Tisty tells it again and it is", async (t) => {
    let shut = true;
    const { frame, askedToOpen } = await folderPage(t, {
      "agents.check": () => (shut ? no() : CHECKED),
    });
    await alerted(frame);
    shut = false;
    await askedToOpen(null);
    await becomes(() => count(frame, "main"), 1);
    assert.equal(await count(frame, "[role=alert]"), 0);
  });

  it("speaks the language it is told", async (t) => {
    const { frame, worn } = await folderPage(t);
    await worn("es");
    await becomes(() => offered(frame, "Skill nueva"), true);
    assert.equal(await offered(frame, "New skill"), false);
  });
});
