import type { AgentWhom, Answer } from "tisty-api";
import { hello, onAsked, saidOf } from "../sdk/bridge.ts";
import * as agents from "./api/agents.ts";
import * as coming from "./api/coming.ts";
import { openDoc } from "./api/docs.ts";
import { bringHook, hooksFound, makeHook, makeSkill, openImport, planFor, readFolder } from "./api/folder.ts";
import { asking } from "./core/asking.ts";
import type { Plan } from "./core/card.ts";
import type { FolderRead } from "./core/folder.ts";
import { latest } from "./core/latest.ts";
import { showTree } from "./handlers/show-tree.ts";
import type { Asks, FolderActions, FolderRights, FoundHook } from "./ui/folder/actions.ts";
import { openFolder } from "./ui/folder/page.ts";
import { wordsIn } from "./words/index.ts";

const PLAN = "plan";
const ASKS: readonly string[] = ["skill", "skill-here", "hook", "found"] satisfies Asks[];

interface Page {
  read: FolderRead | null;
  rights: FolderRights;
  busy: boolean;
  asks: Asks | null;
  found: readonly FoundHook[] | null;
  /** Why the last thing asked was not done. */
  refused: string | null;
  /** Why it could not be read the last time. */
  unread: string | null;
  /** How many times what a new skill would write has been asked again after it could not be known. */
  tries: number;
}

interface Made {
  readonly answer: Answer;
  readonly id?: string | null;
}

const words = () => wordsIn(document.documentElement.lang);
const said = (why: unknown): string =>
  saidOf(why, { timeout: words().t("whyLate") }) ?? words().t("whyLost");

const rightsOf = (granted: readonly string[]): FolderRights => ({
  write: granted.includes("agents.write"),
  hooks: granted.includes("agents.hooks"),
  open: granted.includes("ui.open"),
  bring: granted.includes("agents.import"),
});

async function planOf(name: string, to: AgentWhom): Promise<Plan> {
  try {
    return { folders: await planFor(name, to), unseen: null };
  } catch (why) {
    return { folders: [], unseen: said(why) };
  }
}

export async function start(into: HTMLElement): Promise<void> {
  const page: Page = {
    read: null,
    rights: rightsOf([]),
    busy: false,
    asks: null,
    found: null,
    refused: null,
    unread: null,
    tries: 0,
  };
  const plans = asking(planOf, () => draw());
  const reads = latest(
    readFolder,
    (read) => {
      page.read = read;
      page.unread = null;
      draw();
    },
    (why) => {
      page.unread = said(why);
      draw();
    },
  );
  const looks = latest(
    hooksFound,
    (found) => {
      page.found = found;
      draw();
    },
    (why) => refuse(why),
  );
  const refuse = (why: unknown) => {
    page.refused = said(why);
    draw();
  };
  // Tisty takes what asks the person only within a second of their click, so it is asked before anything is awaited.
  const ask = async (question: Promise<Made | null>): Promise<boolean> => {
    page.refused = null;
    page.busy = true;
    draw();
    try {
      const made = await question;
      const isDone = made?.answer === "done";
      if (isDone) page.asks = null;
      await reads();
      showTree();
      if (isDone && made.id) await openDoc(made.id).catch(() => undefined);
      return isDone;
    } catch (why) {
      page.refused = said(why);
      return false;
    } finally {
      page.busy = false;
      draw();
    }
  };
  const act: FolderActions = {
    retry() {
      page.refused = null;
      page.unread = null;
      draw();
      void reads();
    },
    ask(what) {
      page.asks = what;
      page.refused = null;
      page.found = null;
      plans.keep([]);
      draw();
      if (what === "found") void looks();
    },
    openDoc: (id) => void openDoc(id).catch(refuse),
    openImport: () => void ask(openImport()),
    makeSkill: (asked, everyone) => ask(makeSkill(asked, everyone)),
    makeHook: (asked) => ask(makeHook(asked)),
    bringHook: (key) => ask(bringHook(key)),
    runSync: () => void ask(coming.runSync()),
    setSync: (on, agent) => void ask(coming.setSync(on, agent)),
    giveAll: (id) => void ask(agents.moveSkill(id, "global")),
    resolveDraft: (draft, pressed) => void ask(coming.resolveDraft(draft, pressed)),
    choose(name, to) {
      if (plans.of(PLAN)?.answer?.unseen) page.tries += 1;
      void plans.want(PLAN, JSON.stringify([name, to, page.tries]), name, to);
    },
  };
  const show = openFolder(into, act);
  const draw = () => {
    const { read, refused, unread } = page;
    const draftsUnread = read?.draftsFailed === undefined ? null : said(read.draftsFailed);
    const trouble = refused ?? unread;
    show({ ...page, draftsUnread, trouble, plan: plans.of(PLAN), words: words() });
  };
  const opened = (what: string | null | undefined) => {
    const asks = ASKS.find((one) => one === what);
    if (asks) act.ask(asks as Asks);
  };

  onAsked("look.changed", draw);
  coming.onFolder(({ open }) => {
    opened(open);
    void reads();
  });
  const told = await hello;
  page.rights = rightsOf(told.permissions);
  await reads();
  opened(coming.folderIn(told)?.open);
}

const into = document.getElementById("root");
if (into) void start(into);
