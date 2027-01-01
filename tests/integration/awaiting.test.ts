import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { ReviewCard } from "tisty-api";
import {
  called,
  count,
  filesIn,
  folder,
  gave,
  offered,
  quiet,
  row,
  says,
  sent,
} from "../agents.ts";
import { alerted, no, review } from "../answered.ts";
import { hook } from "../samples.ts";
import { outside, type Shown } from "../shown.ts";
import {
  asksToMake,
  CHECKED,
  FOLDERS,
  folderPage,
  holding,
  keptWith,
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
          fields: { agent: ["global/hook/keys.ps1", "on-{computer}"] },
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

const files = (many: number) =>
  filesIn(Object.fromEntries(Array.from({ length: many }, (_, at) => [`claude/rules/${at}.md`, "Be brief\n"])));

describe("files that wait to be brought", () => {
  for (const [many, said] of [
    [1, "1 file of your agents is not in Agents yet."],
    [3, "3 files of your agents are not in Agents yet."],
  ] as const)
    it(`are counted: ${many}`, async (t) => {
      const { frame } = await folderPage(t, files(many));
      await says(frame, said);
    });

  for (const lacked of ["files.read", "docs.add"])
    it(`are not said without ${lacked}`, async (t) => {
      const { frame } = await folderPage(t, files(2), { without: [lacked] });
      assert.equal(await count(frame, ".waits"), 0);
      assert.equal(await offered(frame, "Bring another file"), false);
    });

  it("are not said when they cannot be looked for", async (t) => {
    const { mine, frame } = await folderPage(t, { ...files(2), "files.list": no });
    assert.equal(called(mine, "files.list")[0]?.refused, "denied");
    assert.equal(await count(frame, ".waits"), 0);
    assert.deepEqual(await named(frame), ["Style"]);
  });
});

const shared = (...ids: readonly string[]) => ({
  "agents.list": { items: ids.map((id) => skillRow(id, { level: "shared" })), next: null },
  ...gave("claude", "agents", "codex", "gemini"),
});
const short = shared("tidy");
const left = (...ids: readonly string[]) => ({
  "store.getAll": ({ key = "" }: { key?: string }) => ({
    items: key === "left-short" ? ids.map((doc) => ({ key, of: { doc }, value: true, synced: false })) : [],
    next: null,
  }),
});

const CHANGED = { places: [outside()] };
const changedOutside = {
  ...holding(
    [
      row("style", { label: "Style" }),
      row("seeds", { label: "Seeds", level: "claude", everyone: false }),
      row("far", { label: "Far", everyone: false }),
    ],
    [paper("style", "all"), paper("seeds", "claude"), paper("far", "other")],
  ),
  "docs.listFolders": { items: [...FOLDERS, { ...folder("other", "root", "Another computer"), computer: "other" }], next: null },
  ...keptWith({ style: {}, seeds: CHANGED, far: CHANGED }),
} as const;
const said = (frame: Frame) => texts(frame, "dl dd > span");

describe("files that changed outside Tisty", () => {
  it("are told with what waits, open their document, and the assistant is not said to be kept up", async (t) => {
    const { mine, frame, press } = await folderPage(t, changedOutside);
    await says(frame, "The file changed outside Tisty");
    assert.deepEqual(await texts(frame, ".waits .files-waiting button"), ["Seeds"]);
    assert.deepEqual(await said(frame), ["Changed outside", "Paused"]);
    await press("Seeds");
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "seeds" }]);
  });

  it("are beside the words to approve, what is to apply here and what is to decide", async (t) => {
    const waits = { style: "not-agreed", seeds: "waiting", tidy: "contested" } as const;
    const { mine, frame, press } = await folderPage(t, {
      ...holding(
        Object.keys(waits).map((id) => row(id, { label: id })),
        Object.keys(waits).map((id) => paper(id, "all")),
      ),
      ...keptWith(Object.fromEntries(Object.entries(waits).map(([id, here]) => [id, { here }]))),
    });
    assert.deepEqual(await texts(frame, ".waits .files-waiting"), [
      "To approvestyle",
      "To apply on this computerseeds",
      "To decidetidy",
    ]);
    assert.deepEqual(await said(frame), ["Something waits for you", "Paused"]);
    await press("seeds");
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "seeds" }]);
  });

  it("are beside what an agent proposes for a file that is there already", async (t) => {
    const { mine, frame, press } = await folderPage(t, {
      ...keptWith({ style: {} }),
      "reviews.list": { items: [review({ of: { doc: "style" } })], next: null },
    });
    assert.deepEqual(await texts(frame, ".waits .files-waiting"), ["To approveStyle"]);
    assert.deepEqual(await said(frame), ["Something waits for you", "Paused"]);
    await press("Style");
    assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "style" }]);
  });

  it("are beside the hooks that wait, and says nothing of an assistant when those could not be read", async (t) => {
    const hooks = holding([row("guard", { kind: "hook", name: "guard.ps1", label: "guard" })], [paper("guard", "home")]);
    const { frame } = await folderPage(t, { ...hooks, "agents.listHooks": { items: [hook("guard", { state: "not-agreed" })], next: null } });
    assert.deepEqual(await texts(frame, ".waits .files-waiting"), ["To approveguard"]);
    const unread = await folderPage(t, { ...hooks, "agents.listHooks": no });
    assert.deepEqual(await said(unread.frame), ["", "Paused"]);
  });

  it("are read once, however many documents there are", async (t) => {
    const { mine } = await folderPage(t, changedOutside);
    assert.equal(called(mine, "mirror.list").length, 1);
  });

  it("are looked for again when the folder changes", async (t) => {
    const world = { style: CHANGED as Partial<Shown> };
    const { frame, askedToOpen } = await folderPage(t, { "mirror.list": () => keptWith(world)["mirror.list"] });
    assert.deepEqual(await said(frame), ["Changed outside", "Paused"]);
    world.style = {};
    await askedToOpen(null);
    assert.deepEqual(await said(frame), ["Kept up to date", "Paused"]);
    assert.equal(await count(frame, ".waits"), 0);
  });

  it("leave the boxes of what is proposed one line under the other", async (t) => {
    const { frame } = await folderPage(t, drafts(asksToMake()));
    const shown = await frame.locator(".waits .notice").evaluate((one) => getComputedStyle(one).display);
    assert.equal(shown, "flow-root");
  });

  it("leave an assistant with nothing said when they could not be read", async (t) => {
    const { frame } = await folderPage(t, { "mirror.list": no });
    assert.deepEqual(await said(frame), ["", "Paused"]);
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
  const leftOf = (mine: Parameters<typeof sent>[0]) =>
    (sent(mine, "store.set") as readonly { of: { doc: string } }[]).map(({ of }) => of.doc);
  const givenOf = (mine: Parameters<typeof sent>[0]) =>
    (sent(mine, "docs.setFields") as readonly { items: readonly { id: string }[] }[]).map(({ items }) => items.map(({ id }) => id));

  it("are given or left at once, but for the ones already left", async (t) => {
    const { mine, press } = await folderPage(t, { ...shared("tidy", "old", "plan"), ...left("old") });
    await press(GIVE);
    await press(LEAVE);
    assert.deepEqual(givenOf(mine), [["tidy", "plan"]]);
    assert.deepEqual(leftOf(mine), ["tidy", "plan"]);
  });

  for (const [name, method] of [[GIVE, "docs.setFields"], [LEAVE, "store.set"]] as const)
    it(`say why «${name}» was denied`, async (t) => {
      const { mine, frame, press } = await folderPage(t, { ...short, [method]: no });
      await press(name);
      assert.equal(called(mine, method)[0]?.refused, "denied");
      await alerted(frame, "main");
    });

  it("are not said once all were left", async (t) => {
    const { frame } = await folderPage(t, { ...short, ...left("tidy") });
    assert.equal(await count(frame, ".waits"), 0);
  });

  it("are left two hundred at a time", async (t) => {
    const { mine, press } = await folderPage(t, shared(...Array.from({ length: 230 }, (_, at) => `s${at}`)));
    await press(LEAVE);
    assert.equal(leftOf(mine).length, 200);
  });

  it("leave nothing asked once there is none to review, so what fails is said", async (t) => {
    const { mine, frame, press } = await folderPage(
      t,
      { "mirror.pause": no },
      { open: "short" },
    );
    assert.equal(await count(frame, "dialog[open]"), 0);
    await press("Stop syncing");
    assert.equal(called(mine, "mirror.pause")[0]?.refused, "denied");
    await alerted(frame, "main");
  });

  it("are reviewed in a window of their own, which shuts once they are settled", async (t) => {
    let isLeft = false;
    const { mine, frame, inside } = await folderPage(
      t,
      {
        ...short,
        "store.getAll": (args) => left(...(isLeft ? ["tidy"] : []))["store.getAll"](args),
        "store.set": () => {
          isLeft = true;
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
    const { mine, press } = await folderPage(t, short);
    await press("Give it to all");
    assert.deepEqual(givenOf(mine), [["tidy"]]);
  });

  it("says why one could not be", async (t) => {
    const { mine, frame, press } = await folderPage(t, { ...short, "docs.setFields": no });
    await press("Give it to all");
    assert.equal(called(mine, "docs.setFields")[0]?.refused, "denied");
    await alerted(frame, "main");
  });

  it("are not given without docs.organize, nor said when denied", async (t) => {
    const shut = await folderPage(t, short, { without: ["docs.organize"] });
    assert.equal(await offered(shut.frame, "Give it to all"), false);
    const { mine, frame } = await folderPage(t, { ...short, "places.list": no });
    assert.equal(called(mine, "places.list")[0]?.refused, "denied");
    assert.equal(await count(frame, ".waits"), 0);
  });
});

describe("the page without a permission", () => {
  const all = {
    ...drafts(asksToMake()),
    ...short,
    ...files(1),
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
    ["docs.add", ["New skill", "Bring another file"]],
    ["mirror.out", ["Look again", "Stop syncing", "Pause Claude"]],
    ["docs.organize", ["Give it to all"]],
    ["reviews.read", ["Approve", "Discard"]],
    ["agents.hooks", []],
    ["files.read", ["Bring another file"]],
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
