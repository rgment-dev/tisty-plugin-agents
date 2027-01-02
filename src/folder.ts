import type { AgentWhom, Answer } from "tisty-api";
import { hello, onAsked, saidOf } from "../sdk/bridge.ts";
import { oneAtATime } from "../sdk/line.ts";
import { openAgentsSettings, openDoc } from "./api/docs.ts";
import { bring, filesOfAssistants } from "./api/files.ts";
import { bringHook, hooksFound, readAwaited, readFolder } from "./api/folder.ts";
import { leaveShort, makeHook, makeSkill, moveSkills } from "./api/founding.ts";
import { keptByMirrors, PausedByThem } from "./api/mirrors.ts";
import { type Allowed, allowed, NotGiven } from "./api/permissions.ts";
import { keepInStep, letRead, placesGiven, runSync, setSync, skillCopies } from "./api/places.ts";
import { openProposed } from "./api/reviews.ts";
import { asking } from "./core/asking.ts";
import type { Plan } from "./core/card.ts";
import {
  ASKS,
  type Asks,
  type Awaited,
  besideNew,
  type FolderRead,
  type FoundHook,
  IDLE,
} from "./core/folder.ts";
import { latest } from "./core/latest.ts";
import type { Mirrored } from "./core/mirrors.ts";
import { type Offered, spotsIn } from "./core/spots.ts";
import { heard, Unasked } from "./core/unasked.ts";
import type { Used } from "./core/used.ts";
import { showTree } from "./handlers/show-tree.ts";
import type { FolderActions, FolderRights, NotIn } from "./ui/folder/actions.ts";
import { openFolder } from "./ui/folder/page.ts";
import { foundingSaid } from "./ui/saying/founding.ts";
import { wordsIn } from "./words/index.ts";

const PLAN = "plan";
// Tisty shows the page once it stops reading for a moment, and there may be hundreds of documents to look at.
const SHOWN_WITHIN_MS = 300;

interface Page {
  read: FolderRead | null;
  /** The documents that wait for the person, or null until they are looked at. */
  awaited: Awaited | null;
  busy: boolean;
  asks: Asks | null;
  found: readonly FoundHook[] | null;
  /** Whether the files of the assistants were looked for since the window to bring them opened. */
  isLooked: boolean;
  /** The files that did not come in the last time, each with why. */
  left: readonly NotIn[];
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
  readonly leaves?: boolean;
  /** Whether its window has something more to say. */
  readonly stays?: boolean;
}

const words = () => wordsIn(document.documentElement.lang);
const said = (why: unknown): string => {
  if (why instanceof Unasked) return words().t("whyUnasked");
  if (why instanceof PausedByThem) return words().t("whyPausedByThem");
  return foundingSaid(why, words()) ?? saidOf(why, { timeout: words().t("whyLate") }) ?? words().t("whyLost");
};

const rightsOf = ({ has, asks, may }: Allowed): FolderRights => ({
  add: may("docs.add"),
  decide: has("reviews.read"),
  asksToDecide: asks("reviews.read"),
  write: may("mirror.out"),
  organize: may("docs.organize"),
  remember: may("store.own"),
  hooks: may("agents.hooks"),
  open: may("ui.open"),
  bring: may("files.read") && may("docs.add"),
});

/** What each window needs to do what it is for: asked for before the person writes anything in it. */
const NEEDS: Partial<Record<Asks, Used>> = {
  skill: "docs.add",
  "skill-here": "docs.add",
  hook: "docs.add",
  found: "agents.hooks",
  bring: "files.read",
  "bring-new": "files.read",
};

async function planOf(name: string, to: AgentWhom): Promise<Plan> {
  try {
    return { folders: await skillCopies(name, to), unseen: null };
  } catch (why) {
    return { folders: [], unseen: said(why) };
  }
}

export async function start(into: HTMLElement): Promise<void> {
  const page: Page = {
    read: null,
    awaited: null,
    busy: false,
    asks: null,
    found: null,
    isLooked: false,
    left: [],
    refused: null,
    unread: null,
    tries: 0,
    goesToIdle: false,
  };
  const allows = allowed(() => draw());
  const files = filesOfAssistants();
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
    async () => {
      await allows.ready;
      return readFolder(allows.has, files);
    },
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
    page.refused = why instanceof NotGiven ? null : said(why);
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
      if (isDone && !made.stays) page.asks = null;
      await reads();
      showTree();
      if (made.leaves) page.refused = words().t("roundLeft");
      const { id } = made;
      if (isDone && id) await allows.using("ui.open", () => openDoc(id)).catch(() => undefined);
      return isDone;
    } catch (why) {
      refuse(why);
      return false;
    } finally {
      page.busy = false;
      draw();
    }
  };
  // Read before, since nothing is awaited between the click and what asks; it is looked at now only when that failed.
  const withKept = async <T>(doing: (kept: Mirrored) => Promise<T>) =>
    doing(page.read?.kept ?? (await keptByMirrors(allows.has)));
  const syncs = () => withKept((kept) => runSync(allows.has, kept));
  const looksForFiles = async () => {
    files.forget();
    await reads();
    page.isLooked = true;
    if (page.read && page.read.offered === null) page.refused = words().t("agentsFilesUnread");
    draw();
  };
  const openBring = async (at: "bring" | "bring-new") => {
    const given = page.read?.places ?? [];
    if (spotsIn(given).length > 0 || (await heard(letRead(given))).answer === "done") act.ask(at);
  };
  // Asked last and right after their yes, so that a no to it leaves what was done as it is.
  const firstSync = async () => {
    const made = await syncs();
    if (made.answer === "done" && allows.asks("files.read"))
      await allows.using("files.read", async () => letRead(await placesGiven())).catch(() => undefined);
    return made;
  };
  const bringAll = async (chosen: readonly Offered[]): Promise<Made> => {
    const { answer, left } = await bring(chosen);
    page.left = left.map(({ name, why }) => ({ name, why: said(why) }));
    return { answer, stays: left.length > 0 };
  };
  const give = (ids: readonly string[]) =>
    allows.using("docs.organize", () => moveSkills(ids, "global", page.read?.rows));
  // One place goes after another, so what was done before one failed is told too.
  const turned = async (on: boolean, agent?: string) => {
    try {
      return await withKept((kept) => setSync(allows.has, on, kept, agent));
    } catch (why) {
      await reads();
      throw why;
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
      const needs = what && NEEDS[what];
      if (needs && allows.asks(needs)) {
        void allows.using(needs, async () => act.ask(what)).catch(refuse);
        return;
      }
      page.asks = what;
      page.refused = null;
      page.found = null;
      page.isLooked = false;
      page.left = [];
      plans.keep([]);
      draw();
      if (what === "found") void looks();
      if (what === "bring" || what === "bring-new") void looksForFiles();
    },
    openDoc: (id) => void allows.using("ui.open", () => openDoc(id)).catch(refuse),
    openBring: () => void allows.using("files.read", () => openBring("bring")).catch(refuse),
    lookAgain() {
      if (rightsOf(allows).bring) void allows.using("files.read", () => openBring("bring-new")).catch(refuse);
      else void ask(allows.using("mirror.out", syncs));
    },
    letRead: () => void heard(letRead(page.read?.places ?? [])).then(looksForFiles, refuse),
    bring: (chosen) => void ask(allows.using("docs.add", () => bringAll(chosen))),
    openSettings: () => void allows.using("ui.open", openAgentsSettings).catch(refuse),
    makeSkill: (asked, everyone) =>
      ask(allows.using("docs.add", () => makeSkill(asked, everyone, page.read ? besideNew(page.read, everyone) : []))),
    makeHook: (asked) => ask(allows.using("docs.add", () => makeHook(asked, page.read?.rows ?? []))),
    bringHook: (key) => ask(allows.using("agents.hooks", () => bringHook(key))),
    async startUp() {
      const isDone = await ask(allows.using("mirror.out", firstSync));
      if (isDone && rightsOf(allows).bring && page.read?.offered?.length) act.ask("bring-new");
    },
    addAssistant: () => void ask(allows.using("mirror.out", () => keepInStep(allows.has))),
    giveShort: (ids) => void ask(give(ids)),
    leaveShort: (ids) => void ask(allows.using("store.own", () => leaveShort(ids))),
    setSync: (on, agent) => void ask(allows.using("mirror.out", () => turned(on, agent))),
    settleDraft: (draft, leaning) => void ask(openProposed(draft, leaning)),
    seeProposed: () => void ask(allows.using("reviews.read", async () => ({ answer: "done" }))),
    choose(name, to) {
      if (plans.of(PLAN)?.answer?.unseen) page.tries += 1;
      void plans.want(PLAN, JSON.stringify([name, to, page.tries]), name, to);
    },
  };
  const show = openFolder(into, act);
  const draw = () => {
    const { read, refused, unread } = page;
    const proposalsUnread = read?.proposalsFailed === undefined ? null : said(read.proposalsFailed);
    const trouble = refused ?? unread;
    const rights = rightsOf(allows);
    show({ ...page, rights, proposalsUnread, trouble, plan: plans.of(PLAN), words: words() });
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
  await allows.looked;
  opened(told.folder?.open);
  await reads();
}

const into = document.getElementById("root");
if (into) void start(into);
