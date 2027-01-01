import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { ReviewCard, TistyMethods } from "tisty-api";
import {
  called,
  count,
  folder,
  nap,
  offered,
  quiet,
  row,
  says,
  sent,
} from "../agents.ts";
import { alerted, no, review } from "../answered.ts";
import { activityBy, doc, place } from "../samples.ts";
import {
  asksToMake,
  CHECKED,
  FOLDERS,
  folderPage,
  holding,
  paper,
  skillRow,
} from "../folder.ts";

const texts = (frame: Frame, selector: string) => frame.locator(selector).allTextContents();
const named = (frame: Frame) => texts(frame, ".papers .named");
const checked = (over: object) => ({ "agents.check": { ...CHECKED, ...over } });

const drafts = (...items: ReviewCard[]) => ({ "reviews.list": { items, next: null } });
const boxes = (frame: Frame) => texts(frame, ".notice > .about > span");

describe("what an assistant asks to make", () => {
  it("is told in a box each, saying who and what", async (t) => {
    const { frame } = await folderPage(
      t,
      drafts(
        asksToMake(),
        asksToMake({
          review: "agent-draft:2",
          title: "keys.ps1",
          fields: { agent: ["claude/hook/keys.ps1", "on-{computer}"] },
          by: { kind: "agent", name: null },
        }),
        asksToMake({ review: "agent-draft:3", title: null, fields: { agent: "global/skill/tidy/SKILL.md" } }),
        asksToMake({ review: "agent-draft:4", title: null, fields: { agent: "claude/memory/note.md" } }),
      ),
    );
    await says(frame, "Waiting for you");
    assert.deepEqual(await boxes(frame), [
      "An agent (claude-code) proposes to make the rule “commits”",
      "An agent proposes to make the hook “keys.ps1”",
      "An agent (claude-code) proposes to make the skill “tidy”",
      "An agent (claude-code) proposes to make a memory",
    ]);
    const leads = await texts(frame, ".change > p");
    assert.match(leads[0] ?? "", /nothing reaches your agents until you approve it/);
    assert.match(leads[1] ?? "", /approving it runs nothing/);
    assert.deepEqual((await texts(frame, ".change .actions button")).slice(0, 2), ["Approve", "Discard"]);
  });

  for (const name of ["Approve", "Discard"]) {
    it(`sends its print with «${name}», and opens what was made`, async (t) => {
      const { mine, press } = await folderPage(t, drafts(asksToMake()));
      assert.deepEqual(sent(mine, "reviews.list"), [{ kinds: ["change", "new"], fields: true }]);
      await press(name);
      assert.deepEqual(sent(mine, "reviews.open"), [
        { review: "agent-draft:1", print: "dp", suggest: name === "Approve" ? "take" : "leave" },
      ]);
      assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "made" }]);
    });

    it(`opens nothing when «${name}» is declined`, async (t) => {
      const { mine, told, press } = await folderPage(t, drafts(asksToMake()));
      told.answer = "declined";
      await press(name);
      assert.deepEqual(sent(mine, "ui.open"), []);
    });

    it(`says why «${name}» was denied`, async (t) => {
      const answers = { ...drafts(asksToMake()), "reviews.open": no };
      const { mine, frame, press } = await folderPage(t, answers);
      await press(name);
      assert.equal(called(mine, "reviews.open")[0]?.refused, "denied");
      await alerted(frame, "main");
    });
  }

  it("is found on a later page, and what others ask to make is not told", async (t) => {
    const others = [asksToMake({ by: { kind: "plugin", name: "x" } }), asksToMake({ fields: { tags: "none" } })];
    const { mine, frame, press } = await folderPage(t, {
      "reviews.list": ({ after }: { after?: string }) =>
        after ? { items: [asksToMake({ review: "agent-draft:2" })], next: null } : { items: others, next: "p2" },
    });
    assert.equal((await boxes(frame)).length, 1);
    await press("Approve");
    assert.deepEqual(
      sent(mine, "reviews.open").map((one) => (one as { review: string }).review),
      ["agent-draft:2"],
    );
  });

  it("is not told without reviews.read, and where to give it is", async (t) => {
    const { mine, frame } = await folderPage(t, drafts(asksToMake()), { without: ["reviews.read"] });
    assert.deepEqual(called(mine, "reviews.list"), []);
    assert.deepEqual(await boxes(frame), []);
    await says(frame, "Agents has no permission to show what your agents propose.");
  });

  it("draws the rest when the drafts are denied", async (t) => {
    const { mine, frame } = await folderPage(t, { "reviews.list": no });
    assert.equal(called(mine, "reviews.list")[0]?.refused, "denied");
    assert.deepEqual(await named(frame), ["Style"]);
  });

  it("says they could not be read, and reads them again", async (t) => {
    let shut = true;
    const { frame, press } = await folderPage(t, {
      "reviews.list": () => (shut ? no() : { items: [asksToMake()], next: null }),
    });
    await says(frame, "What your agents propose could not be read.");
    await alerted(frame, ".waits");
    shut = false;
    await press("Try again");
    assert.equal(await count(frame, "[role=alert]"), 0);
    assert.equal((await boxes(frame)).length, 1);
  });
});

const files = (many: number) => ({
  "agents.getWaiting": { files: Array.from({ length: many }, (_, at) => `${at}`), fresh: 0, memories: [] },
});

describe("files that wait to be brought", () => {
  for (const [many, said] of [
    [1, "1 file of your agents is not in Agents yet."],
    [3, "3 files of your agents are not in Agents yet."],
  ] as const)
    it(`are counted: ${many}`, async (t) => {
      const { frame } = await folderPage(t, files(many));
      await says(frame, said);
    });

  it("are brought in Tisty's own window", async (t) => {
    const { mine, press } = await folderPage(t, files(1));
    await press("Bring another file");
    assert.deepEqual(sent(mine, "agents.openImport"), [{}]);
  });

  it("says why they could not be", async (t) => {
    const answers = { ...files(1), "agents.openImport": no };
    const { mine, frame, press } = await folderPage(t, answers);
    await press("Bring another file");
    assert.equal(called(mine, "agents.openImport")[0]?.refused, "denied");
    await alerted(frame, "main");
  });

  it("are not said without agents.import", async (t) => {
    const { frame } = await folderPage(t, files(2), { without: ["agents.import"] });
    assert.equal(await count(frame, ".waits"), 0);
    assert.equal(await offered(frame, "Bring another file"), false);
  });

  it("are not said when the count is denied", async (t) => {
    const { mine, frame } = await folderPage(t, { "agents.getWaiting": no });
    assert.equal(called(mine, "agents.getWaiting")[0]?.refused, "denied");
    assert.equal(await count(frame, ".waits"), 0);
    assert.deepEqual(await named(frame), ["Style"]);
  });
});

const falls = (id: string, left = false) => ({ id, name: id, left, readers: ["Codex", "Gemini"] });
const short = {
  "agents.getReaders": { readers: [], short: [falls("tidy")] },
};

const OUTSIDE = { kind: "outside", gone: false, mine: true } as const;
const outside = {
  ...holding(
    [
      row("style", { label: "Style" }),
      row("seeds", { label: "Seeds", level: "claude", everyone: false }),
      row("far", { label: "Far", everyone: false }),
    ],
    [paper("style", "all"), paper("seeds", "claude"), paper("far", "other")],
  ),
  "docs.listFolders": { items: [...FOLDERS, folder("other", "root", "Another computer")], next: null },
  "agents.get": ({ id }: { id: string }) =>
    doc({ label: id, places: [place(id === "seeds" ? { state: OUTSIDE } : {})] }),
};
const kept = (frame: Frame) => texts(frame, "dl dd > span");

describe("files that changed outside Tisty", () => {
  it("are told with what waits, open their document, and the assistant is not said to be kept up", async (t) => {
    const { mine, frame, press } = await folderPage(t, outside);
    await says(frame, "The file changed outside Tisty");
    assert.deepEqual(await texts(frame, ".waits .files-waiting button"), ["seeds"]);
    assert.deepEqual(await kept(frame), ["Changed outside", "Paused"]);
    await press("seeds");
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "seeds" }]);
  });

  it("are beside the words to approve, what is to apply here and what is to decide", async (t) => {
    const waits = { style: "not-agreed", seeds: "waiting", tidy: "contested" } as const;
    const { mine, frame, press } = await folderPage(t, {
      ...holding(
        Object.keys(waits).map((id) => row(id, { label: id })),
        Object.keys(waits).map((id) => paper(id, "all")),
      ),
      "agents.get": ({ id }) =>
        doc({ label: id, here: waits[id as keyof typeof waits], places: [] }),
    });
    assert.deepEqual(await texts(frame, ".waits .files-waiting"), [
      "To approvestyle",
      "To apply on this computerseeds",
      "To decidetidy",
    ]);
    assert.deepEqual(await kept(frame), ["Something waits for you", "Paused"]);
    await press("seeds");
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "seeds" }]);
  });

  it("are beside what an agent proposes for a file that is there already", async (t) => {
    const { mine, frame, press } = await folderPage(t, {
      "agents.get": () => doc({ label: "Style", here: "applied" }),
      "reviews.list": { items: [review({ of: { doc: "style" } })], next: null },
    });
    assert.deepEqual(await texts(frame, ".waits .files-waiting"), ["To approveStyle"]);
    assert.deepEqual(await kept(frame), ["Something waits for you", "Paused"]);
    await press("Style");
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "style" }]);
  });

  it("are looked for only in what this computer writes", async (t) => {
    const { mine } = await folderPage(t, outside);
    assert.deepEqual(sent(mine, "agents.get"), [{ id: "style" }, { id: "seeds" }]);
  });

  it("are looked for once the page had the time to show, which Tisty gives it when it stops reading", async (t) => {
    const at = { read: 0, looked: 0 };
    await folderPage(t, {
      ...holding([skillRow("tidy", { everyone: false })], [paper("tidy", "home")]),
      "activity.get": ({ of }: TistyMethods["activity.get"]["args"]) => {
        at.read = Date.now();
        return activityBy(() => null)({ of });
      },
      "agents.get": () => {
        at.looked ||= Date.now();
        return doc({});
      },
    });
    assert.ok(at.looked - at.read >= 250, `${at.looked - at.read} ms`);
  });

  it("are told as they are found, and before the files that skills carry along are looked at", async (t) => {
    const asked: string[] = [];
    let answers = () => {};
    const held = new Promise<void>((done) => {
      answers = done;
    });
    const { mine, frame } = await folderPage(t, {
      ...holding(
        [
          skillRow("bees", { id: "photo", name: "bees/photo.txt" }),
          skillRow("bees", { id: "bees" }),
          row("style", { label: "Style" }),
        ],
        [paper("photo", "all"), paper("bees", "all"), paper("style", "all")],
      ),
      "agents.get": async ({ id }: { id: string }) => {
        asked.push(id);
        if (id === "photo") await held;
        return doc({ label: id, places: [place(id === "style" ? { state: OUTSIDE } : {})] });
      },
    });
    assert.deepEqual(await texts(frame, ".waits .files-waiting button"), ["style"]);
    assert.deepEqual(asked, ["bees", "style", "photo"]);
    assert.deepEqual(await kept(frame), ["Changed outside", "Paused"]);
    answers();
    await quiet(mine);
    assert.deepEqual(await texts(frame, ".waits .files-waiting button"), ["style"]);
  });

  it("leave no assistant said to be kept up when one is settled, until the rest is looked at again", async (t) => {
    const world = { style: OUTSIDE as object, held: Promise.resolve() };
    let answers = () => {};
    const { mine, frame, askedToOpen } = await folderPage(t, {
      ...holding(
        [row("style", { label: "Style" }), row("late", { label: "Late" })],
        [paper("style", "all"), paper("late", "all")],
      ),
      "agents.get": async ({ id }: { id: string }) => {
        if (id === "late") await world.held;
        return doc({ label: id, places: [place((id === "style" ? { state: world.style } : {}) as object)] });
      },
    });
    assert.deepEqual(await kept(frame), ["Changed outside", "Paused"]);
    world.style = { kind: "synced" };
    world.held = new Promise((done) => {
      answers = done;
    });
    await askedToOpen(null);
    assert.equal(await count(frame, ".waits"), 0);
    assert.deepEqual(await kept(frame), ["", "Paused"]);
    answers();
    await quiet(mine);
    assert.deepEqual(await kept(frame), ["Kept up to date", "Paused"]);
  });

  it("are looked for again when the folder changes", async (t) => {
    const world = { state: OUTSIDE as object };
    const { frame, askedToOpen } = await folderPage(t, {
      "agents.get": () => doc({ places: [place(world as object)] }),
    });
    assert.deepEqual(await kept(frame), ["Changed outside", "Paused"]);
    world.state = { kind: "synced" };
    await askedToOpen(null);
    assert.deepEqual(await kept(frame), ["Kept up to date", "Paused"]);
    assert.equal(await count(frame, ".waits"), 0);
  });

  it("are told though the folder goes on changing while they are looked for", async (t) => {
    const world = { asked: 0 };
    const { mine, frame } = await folderPage(t, {
      "agents.get": async () => {
        world.asked += 1;
        await nap(120);
        return doc({ places: [place({ state: OUTSIDE })] });
      },
    });
    const before = world.asked;
    for (let at = 0; at < 6; at += 1) {
      await mine.ask(frame, "folder.changed", { folder: "root", open: null });
      await nap(40);
    }
    await quiet(mine);
    assert.deepEqual(await kept(frame), ["Changed outside", "Paused"]);
    assert.ok(world.asked - before < 6, `${world.asked - before} passes`);
  });

  it("leave the boxes of what is proposed one line under the other", async (t) => {
    const { frame } = await folderPage(t, drafts(asksToMake()));
    const shown = await frame.locator(".waits .notice").evaluate((one) => getComputedStyle(one).display);
    assert.equal(shown, "flow-root");
  });

  it("leave an assistant with nothing said when one could not be read", async (t) => {
    const { frame } = await folderPage(t, { "agents.get": no });
    assert.deepEqual(await kept(frame), ["", "Paused"]);
  });

  it("are not looked for while the folder does not sync", async (t) => {
    const { mine } = await folderPage(t, checked({ consented: true, allOn: false }));
    assert.deepEqual(called(mine, "agents.get"), []);
  });
});

const reader = (id: string, name: string, said: "unasked" | "yes" | "not-now") => ({
  id,
  name,
  said,
  folder: `{home}/.${id}/skills`,
  clashes: [],
});
const readers = {
  "agents.getReaders": {
    readers: [
      reader("opencode", "OpenCode", "unasked"),
      reader("goose", "Goose", "yes"),
      reader("amp", "Amp", "not-now"),
    ],
    short: [],
  },
};

describe("assistants that wait for a yes to get the skills for all", () => {
  it("lead to where it is given, and those who have an answer are not named", async (t) => {
    const { mine, frame, press } = await folderPage(t, readers);
    assert.deepEqual(await texts(frame, ".waits .files-waiting button"), ["Give your skills to OpenCode"]);
    await press("Give your skills to OpenCode");
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "settings", section: "agents" }]);
  });

  it("say why when Settings cannot be opened", async (t) => {
    const { mine, frame, press } = await folderPage(t, { ...readers, "ui.open": no });
    await press("Give your skills to OpenCode");
    assert.equal(called(mine, "ui.open")[0]?.refused, "denied");
    await alerted(frame, "main");
  });
});

describe("skills some assistant does not get", () => {
  it("are named with who reads them, and open", async (t) => {
    const { mine, frame, press } = await folderPage(t, short);
    await says(frame, "Skills Claude Code does not get");
    await says(frame, "Read today by Codex, Gemini.");
    await press("tidy");
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "tidy" }]);
  });

  const GIVE = "Give them to all";
  const LEAVE = "Leave them as they are";
  const shared = (...ids: readonly string[]) => ({
    "agents.list": { items: ids.map((id) => skillRow(id, { level: "shared" })), next: null },
  });
  const leftOf = (mine: Parameters<typeof sent>[0]) =>
    (sent(mine, "store.set") as readonly { of: { doc: string } }[]).map(({ of }) => of.doc);
  const givenOf = (mine: Parameters<typeof sent>[0]) =>
    (sent(mine, "docs.setFields") as readonly { items: readonly { id: string }[] }[]).map(({ items }) => items.map(({ id }) => id));

  it("are given or left at once, but for the ones already left", async (t) => {
    const all = { readers: [], short: [falls("tidy"), falls("old", true), falls("plan")] };
    const { mine, press } = await folderPage(t, { "agents.getReaders": all, ...shared("tidy", "old", "plan") });
    await press(GIVE);
    await press(LEAVE);
    assert.deepEqual(givenOf(mine), [["tidy", "plan"]]);
    assert.deepEqual(leftOf(mine), ["tidy", "plan"]);
  });

  for (const [name, method] of [[GIVE, "docs.setFields"], [LEAVE, "store.set"]] as const)
    it(`say why «${name}» was denied`, async (t) => {
      const { mine, frame, press } = await folderPage(t, { ...short, ...shared("tidy"), [method]: no });
      await press(name);
      assert.equal(called(mine, method)[0]?.refused, "denied");
      await alerted(frame, "main");
    });

  it("are not said once all were left", async (t) => {
    const all = { readers: [], short: [falls("tidy", true)] };
    const { frame } = await folderPage(t, { "agents.getReaders": all });
    assert.equal(await count(frame, ".waits"), 0);
  });

  it("are left two hundred at a time", async (t) => {
    const all = Array.from({ length: 230 }, (_, at) => falls(`s${at}`));
    const { mine, press } = await folderPage(t, {
      "agents.getReaders": { readers: [], short: all },
    });
    await press(LEAVE);
    assert.equal(leftOf(mine).length, 200);
  });

  it("leave nothing asked once there is none to review, so what fails is said", async (t) => {
    const { mine, frame, press } = await folderPage(
      t,
      { "agents.setSync": no },
      { open: "short" },
    );
    assert.equal(await count(frame, "dialog[open]"), 0);
    await press("Stop syncing");
    assert.equal(called(mine, "agents.setSync")[0]?.refused, "denied");
    await alerted(frame, "main");
  });

  it("are reviewed in a window of their own, which shuts once they are settled", async (t) => {
    let left = false;
    const { mine, frame, inside } = await folderPage(
      t,
      {
        "agents.getReaders": () => ({ readers: [], short: [falls("tidy", left)] }),
        "store.set": () => {
          left = true;
          return null;
        },
      },
      { open: "short" },
    );
    assert.equal(await count(frame, "dialog[open]"), 1);
    await inside(LEAVE).click();
    await quiet(mine);
    assert.deepEqual(leftOf(mine), ["tidy"]);
    assert.equal(await count(frame, "dialog[open]"), 0);
  });

  it("are given to all", async (t) => {
    const { mine, press } = await folderPage(t, { ...short, ...shared("tidy") });
    await press("Give it to all");
    assert.deepEqual(givenOf(mine), [["tidy"]]);
  });

  it("says why one could not be", async (t) => {
    const { mine, frame, press } = await folderPage(t, { ...short, ...shared("tidy"), "docs.setFields": no });
    await press("Give it to all");
    assert.equal(called(mine, "docs.setFields")[0]?.refused, "denied");
    await alerted(frame, "main");
  });

  it("are not given without docs.organize, nor said when denied", async (t) => {
    const shut = await folderPage(t, short, { without: ["docs.organize"] });
    assert.equal(await offered(shut.frame, "Give it to all"), false);
    const { mine, frame } = await folderPage(t, { "agents.getReaders": no });
    assert.equal(called(mine, "agents.getReaders")[0]?.refused, "denied");
    assert.equal(await count(frame, ".waits"), 0);
  });
});

describe("the page without a permission", () => {
  const all = {
    ...drafts(asksToMake()),
    ...files(1),
    ...short,
    ...checked({ allOn: true }),
  };
  const present = async (frame: Frame) => {
    const names = [
      "New skill",
      "New hook",
      "Look again",
      "Stop syncing",
      "Pause Claude",
      "Give it to all",
      "Approve",
      "Bring another file",
    ];
    const there = await Promise.all(names.map((name) => offered(frame, name)));
    return names.filter((_, at) => there[at]);
  };

  for (const [permission, gone] of [
    ["docs.add", ["New skill"]],
    ["agents.write", ["Look again", "Stop syncing", "Pause Claude"]],
    ["docs.organize", ["Give it to all"]],
    ["reviews.read", ["Approve", "Discard"]],
    ["agents.hooks", []],
    ["agents.import", ["Bring another file"]],
  ] as const)
    it(`leaves out what ${permission} is for, and nothing else`, async (t) => {
      const whole = await present((await folderPage(t, all)).frame);
      assert.equal(whole.length, 8);
      const { frame } = await folderPage(t, all, { without: [permission] });
      assert.deepEqual(
        await present(frame),
        whole.filter((name) => !(gone as readonly string[]).includes(name)),
      );
    });
});
