import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Frame } from "playwright-core";
import type { AgentDraft } from "tisty-api";
import {
  becomes,
  button,
  called,
  count,
  folder,
  nap,
  offered,
  quiet,
  row,
  says,
  sent,
  skillMeter,
  state,
  text,
} from "../agents.ts";
import { alerted, no, proposed } from "../answered.ts";
import { doc, place } from "../samples.ts";
import {
  CHECKED,
  DRAFT,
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
    const { mine, frame, press } = await folderPage(t, checked({ folder: null, consented: false }));
    await says(frame, "Your agents, in one place");
    for (const name of ["New skill", "New hook", "Look again", "Stop syncing", "Sync"])
      assert.equal(await offered(frame, name), false, name);
    assert.deepEqual(await shelves(frame), []);
    assert.deepEqual(called(mine, "docs.list"), []);
    await press("Bring");
    assert.deepEqual(sent(mine, "agents.runSync"), [{}]);
  });

  it("resumes what was paused when the files are brought with no folder left", async (t) => {
    const over = checked({ folder: null, consented: true, allOn: false });
    const { mine, press } = await folderPage(t, over);
    await press("Bring");
    assert.deepEqual(sent(mine, "agents.setSync"), [{ on: true }]);
    assert.deepEqual(sent(mine, "agents.runSync"), []);
  });

  it("says it does not sync once brought, and offers to start", async (t) => {
    const over = checked({ consented: true, allOn: false });
    const { mine, frame, press } = await folderPage(t, over);
    await says(frame, "Not synced with your agents");
    assert.ok(!(await text(frame)).includes("Your agents, in one place"));
    assert.equal(await count(frame, "dl .fact"), 1);
    for (const name of ["New skill", "New hook"]) assert.equal(await offered(frame, name), true, name);
    assert.equal(await offered(frame, "Look again"), false);
    await press("Sync");
    assert.deepEqual(sent(mine, "agents.setSync"), [{ on: true }]);
  });

  it("says which assistants it keeps up, when it syncs", async (t) => {
    const { frame } = await folderPage(t);
    await says(frame, "Files of your agents on this computer");
    assert.deepEqual(await texts(frame, "dl dt"), ["Files of your agents on this computer", ...SYNC_ROWS]);
    assert.deepEqual(await texts(frame, "dl dd > span"), ["Kept up to date", "Paused"]);
    assert.equal(await offered(frame, "Sync"), false);
  });

  it("says how much the folder holds, or that it holds nothing", async (t) => {
    const full = await folderPage(t);
    await says(full.frame, "1 folder · 1 paper in all");
    const empty = await folderPage(t, holding([], []));
    await says(empty.frame, "nothing in here yet");
  });
});

const turns = [
  ["Stop syncing", "agents.setSync", { on: false }],
  ["Pause Claude", "agents.setSync", { on: false, agent: "claude" }],
  ["Resume Codex", "agents.setSync", { on: true, agent: "codex" }],
  ["Look again", "agents.runSync", {}],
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

const drafts = (...items: AgentDraft[]) => ({ "agents.listDrafts": { items, next: null } });
const boxes = (frame: Frame) => texts(frame, ".notice > .about > span");

describe("what an assistant asks to make", () => {
  it("is told in a box each, saying who and what", async (t) => {
    const { frame } = await folderPage(
      t,
      drafts(
        DRAFT,
        { ...DRAFT, id: "d2", kind: "hook", name: "keys.ps1", via: null },
        { ...DRAFT, id: "d3", kind: "skill", name: "tidy" },
        { ...DRAFT, id: "d4", kind: "memory", name: "note" },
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
      const { mine, press } = await folderPage(t, drafts(DRAFT));
      await press(name);
      assert.deepEqual(sent(mine, "agents.resolveDraft"), [
        { id: "d1", print: "dp", leaning: name === "Approve" ? "approve" : "discard" },
      ]);
      assert.deepEqual(sent(mine, "ui.open"), [{ kind: "doc", id: "made" }]);
    });

    it(`opens nothing when «${name}» is declined`, async (t) => {
      const { mine, told, press } = await folderPage(t, drafts(DRAFT));
      told.answer = "declined";
      await press(name);
      assert.deepEqual(sent(mine, "ui.open"), []);
    });

    it(`says why «${name}» was denied`, async (t) => {
      const answers = { ...drafts(DRAFT), "agents.resolveDraft": no };
      const { mine, frame, press } = await folderPage(t, answers);
      await press(name);
      assert.equal(called(mine, "agents.resolveDraft")[0]?.refused, "denied");
      await alerted(frame, "main");
    });
  }

  it("is told without buttons without agents.write", async (t) => {
    const { frame } = await folderPage(t, drafts(DRAFT), { without: ["agents.write"] });
    assert.equal((await boxes(frame)).length, 1);
    assert.equal(await offered(frame, "Approve"), false);
    assert.equal(await offered(frame, "Discard"), false);
  });

  it("draws the rest when the drafts are denied", async (t) => {
    const { mine, frame } = await folderPage(t, { "agents.listDrafts": no });
    assert.equal(called(mine, "agents.listDrafts")[0]?.refused, "denied");
    assert.deepEqual(await named(frame), ["Style"]);
  });

  it("says they could not be read, and reads them again", async (t) => {
    let shut = true;
    const { frame, press } = await folderPage(t, {
      "agents.listDrafts": () => (shut ? no() : { items: [DRAFT], next: null }),
    });
    await says(frame, "What your agents ask to create could not be read.");
    await alerted(frame, ".waits");
    shut = false;
    await press("Try again");
    assert.equal(await count(frame, "[role=alert]"), 0);
    assert.equal((await boxes(frame)).length, 1);
  });
});

const files = (many: number) => ({
  "agents.getWaiting": { files: Array.from({ length: many }, (_, at) => `${at}`), memories: [] },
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

const short = {
  "agents.getReaders": { readers: [], short: [{ id: "tidy", name: "tidy", readers: ["Codex", "Gemini"] }] },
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
      "agents.get": () => doc({ label: "Style", here: "applied", proposal: proposed() }),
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
    const { frame } = await folderPage(t, { "agents.listDrafts": { items: [DRAFT], next: null } });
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

  it("are given to all", async (t) => {
    const { mine, press } = await folderPage(t, short);
    await press("Give it to all");
    assert.deepEqual(sent(mine, "agents.moveSkill"), [{ id: "tidy", to: "global" }]);
  });

  it("says why one could not be", async (t) => {
    const { mine, frame, press } = await folderPage(t, { ...short, "agents.moveSkill": no });
    await press("Give it to all");
    assert.equal(called(mine, "agents.moveSkill")[0]?.refused, "denied");
    await alerted(frame, "main");
  });

  it("are not given without agents.write, nor said when denied", async (t) => {
    const shut = await folderPage(t, short, { without: ["agents.write"] });
    assert.equal(await offered(shut.frame, "Give it to all"), false);
    const { mine, frame } = await folderPage(t, { "agents.getReaders": no });
    assert.equal(called(mine, "agents.getReaders")[0]?.refused, "denied");
    assert.equal(await count(frame, ".waits"), 0);
  });
});

const many = (length: number) => {
  const ids = Array.from({ length }, (_, at) => `rule-${String(at).padStart(2, "0")}`);
  return holding(
    ids.map((id) => row(id)),
    ids.map((id) => paper(id, "all")),
  );
};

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
    const waits = { "agents.getWaiting": { files: [], memories: ["claude"] } };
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
    [skillRow("idle"), skillRow("busy")],
    [paper("idle", "all"), paper("busy", "all")],
  ),
  "agents.getMeters": {
    hooks: [],
    skills: [skillMeter({ name: "idle", uses: 0 }), skillMeter({ name: "busy", uses: 4 })],
    countsSkills: true,
  },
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

  it("are not listed when the figures are denied", async (t) => {
    const { mine, frame } = await folderPage(t, { ...used, "agents.getMeters": no });
    assert.equal(called(mine, "agents.getMeters")[0]?.refused, "denied");
    assert.equal(await count(frame, ".idle"), 0);
  });
});

describe("the page without a permission", () => {
  const all = {
    ...drafts(DRAFT),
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
    ["agents.write", ["New skill", "Look again", "Stop syncing", "Pause Claude", "Give it to all", "Approve"]],
    ["agents.hooks", ["New hook"]],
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

describe("a page that cannot be read", () => {
  for (const method of ["agents.check", "agents.list", "docs.listFolders", "docs.list"] as const)
    it(`says why when ${method} is denied, and tries again`, async (t) => {
      let shut = true;
      const then = {
        "agents.check": CHECKED,
        "agents.list": { items: [], next: null },
        "docs.listFolders": { items: FOLDERS, next: null },
        "docs.list": { items: [], next: null },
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
