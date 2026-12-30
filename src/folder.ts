import type { AgentWhom, Answer } from "tisty-api";
import { hello, onAsked, saidOf } from "../sdk/bridge.ts";
import { oneAtATime } from "../sdk/line.ts";
import * as agents from "./api/agents.ts";
import { openAgentsSettings, openDoc } from "./api/docs.ts";
import { bringHook, hooksFound, makeHook, makeSkill, planFor, readAwaited, readFolder } from "./api/folder.ts";
import { asking } from "./core/asking.ts";
import type { Plan } from "./core/card.ts";
import { ASKS, type Asks, IDLE, type Awaited, type FolderRead, type FoundHook } from "./core/folder.ts";
import { latest } from "./core/latest.ts";
import { heard, Unasked } from "./core/unasked.ts";
import { showTree } from "./handlers/show-tree.ts";
import type { FolderActions, FolderRights } from "./ui/folder/actions.ts";
import { openFolder } from "./ui/folder/page.ts";
import { wordsIn } from "./words/index.ts";

const PLAN = "plan";
// Tisty shows the page once it stops reading for a moment, and there may be hundreds of documents to look at.
const SHOWN_WITHIN_MS = 300;

interface Page {
  read: FolderRead | null;
  /** The documents that wait for the person, or null until they are looked at. */
  awaited: Awaited | null;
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
  /** Whether it was opened to see the skills nobody used, and they are still to be shown. */
  goesToIdle: boolean;
}

interface Made {
  readonly answer: Answer;
  readonly id?: string | null;
}

const words = () => wordsIn(document.documentElement.lang);
const said = (why: unknown): string => {
  if (why instanceof Unasked) return words().t("whyUnasked");
  return saidOf(why, { timeout: words().t("whyLate") }) ?? words().t("whyLost");
};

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
    awaited: null,
    rights: rightsOf([]),
    busy: false,
    asks: null,
    found: null,
    refused: null,
    unread: null,
    tries: 0,
    goesToIdle: false,
  };
  const plans = asking(planOf, () => draw());
  // It goes through every document, so one under way is let end: started over at each change, it might never say anything.
  const looksAtDocs = oneAtATime(async () => {
    if (!page.awaited) await new Promise((done) => setTimeout(done, SHOWN_WITHIN_MS));
    if (!page.read) return;
    const tell = (awaited: Awaited) => {
      page.awaited = awaited;
      draw();
    };
    tell(await readAwaited(page.read, page.awaited, tell));
  });
  const reads = latest(
    readFolder,
    (read) => {
      page.read = read;
      page.unread = null;
      if (page.asks === "short" && read.short.length === 0) page.asks = null;
      draw();
      looksAtDocs();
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
  const ask = async (question: Promise<Made>): Promise<boolean> => {
    page.refused = null;
    page.busy = true;
    draw();
    try {
      const made = await heard(question);
      const isDone = made.answer === "done";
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
    openImport: () => void ask(agents.openImport()),
    lookAgain: () => void ask(page.rights.bring ? agents.lookAgain() : agents.runSync()),
    openSettings: () => void openAgentsSettings().catch(refuse),
    makeSkill: (asked, everyone) => ask(makeSkill(asked, everyone)),
    makeHook: (asked) => ask(makeHook(asked)),
    bringHook: (key) => ask(bringHook(key)),
    runSync: () => void ask(agents.runSync()),
    resolveShort: (ids, answer) => void ask(agents.resolveShort(ids, answer)),
    setSync: (on, agent) => void ask(agents.setSync(on, agent)),
    giveAll: (id) => void ask(agents.moveSkill(id, "global")),
    resolveDraft: (draft, leaning) => void ask(agents.resolveDraft(draft, leaning)),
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
    if (!read || !page.goesToIdle) return;
    page.goesToIdle = false;
    into.querySelector(`#${IDLE}`)?.scrollIntoView({ block: "center" });
  };
  const opened = (what: string | null | undefined) => {
    const asks = ASKS.find((one) => one === what);
    if (asks && asks !== page.asks) act.ask(asks);
    page.goesToIdle = what === IDLE;
  };

  onAsked("look.changed", draw);
  onAsked("folder.changed", ({ open }) => {
    opened(open);
    void reads();
  });
  const told = await hello;
  page.rights = rightsOf(told.permissions);
  opened(told.folder?.open);
  await reads();
}

const into = document.getElementById("root");
if (into) void start(into);
