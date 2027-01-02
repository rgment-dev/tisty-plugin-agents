import type {
  AgentWhom,
  Answer,
  CardChangedArgs,
  HookTried,
} from "tisty-api";
import { hello, onAsked, Refused, saidOf } from "../sdk/bridge.ts";
import { figuresOf, setMark } from "./api/activity.ts";
import * as agents from "./api/agents.ts";
import { copyLink, copyPath, copyText, openMenu, readCard, resize, setEditing } from "./api/card.ts";
import { goBackTo, copyText as wordsOfCopy } from "./api/copies.ts";
import { copyRule, goByFolder, moveSkills, setHeader, setTrigger } from "./api/founding.ts";
import { openAgentsSettings, openHistory } from "./api/docs.ts";
import { keptByMirrors, leaveToThem, PausedByThem } from "./api/mirrors.ts";
import { type Allowed, allowed, NotGiven } from "./api/permissions.ts";
import { approveAgain, registerHook, takeOutHook } from "./api/hooks.ts";
import { leadTo, setHere as goHere, setSync, skillCopies } from "./api/places.ts";
import { differenceOf, openProposed, openWaiting } from "./api/reviews.ts";
import { asking } from "./core/asking.ts";
import { type CardFile, isTouched } from "./core/card-files.ts";
import { type CardRead, type Compared, type Plan, rightsOf } from "./core/card.ts";
import { markAt, type Period } from "./core/hook-figures.ts";
import { isWhole, type Whole } from "./core/hook-links.ts";
import { latest } from "./core/latest.ts";
import type { Mirrored, Waits } from "./core/mirrors.ts";
import { whomOf } from "./core/places.ts";
import type { Side } from "./core/settling.ts";
import { folderOf } from "./core/skill-head.ts";
import { heard, Unasked } from "./core/unasked.ts";
import { isDroid } from "./core/droid-hooks.ts";
import { showTree } from "./handlers/show-tree.ts";
import type { Actions, Now } from "./ui/actions.ts";
import { openCard } from "./ui/card.ts";
import { triggerSaid } from "./ui/saying/hooks.ts";
import { foundingSaid } from "./ui/saying/founding.ts";
import { wordsIn } from "./words/index.ts";

const TALLEST = 2400;
const PLAN = "plan";
const PERIOD: Period = "change";

interface Page {
  told: CardChangedArgs | undefined;
  /** How many times Tisty has said the document changed. */
  turn: number;
  read: { readonly id: string; readonly card: CardRead | null } | null;
  refused: string | null;
  unread: string | null;
  busy: boolean;
  /** Whom they are thinking of giving the skill to. */
  to: AgentWhom | null;
  /** Which calls of a hook its figures count. */
  period: Period;
  /** How many times what that would change has been asked again after it could not be known. */
  tries: number;
}

const words = () => wordsIn(document.documentElement.lang);
const said = (why: unknown): string => {
  if (why instanceof Unasked) return words().t("whyUnasked");
  if (why instanceof PausedByThem) return words().t("whyPausedByThem");
  return foundingSaid(why, words()) ?? saidOf(why, { timeout: words().t("whyLate") }) ?? words().t("whyLost");
};

function partUnread({ keptFailed, hookFailed, proposedFailed }: CardRead): Now["partUnread"] {
  if (keptFailed !== undefined) return { what: "agentKeptUnread", why: said(keptFailed) };
  if (hookFailed !== undefined) return { what: "agentHookUnread", why: said(hookFailed) };
  return proposedFailed === undefined ? null : { what: "agentProposedUnread", why: said(proposedFailed) };
}

const usedSaid = ({ trigger }: Whole): string => triggerSaid(trigger, words());

/** Where a hook is and how, for its rows to be drawn again once that changes. */
const standing = (card: CardRead | null | undefined): string | undefined =>
  card?.hook && JSON.stringify(card.hook.seats.map(({ state }) => state));

/** Tisty asks nothing of a script that nothing here runs. That ends as any other try: saying which kind it is. */
async function tried(id: string, needs: string | null, distro?: string): Promise<HookTried> {
  try {
    return await agents.runHook(id, distro);
  } catch (why) {
    if (!needs || distro || !(why instanceof Refused) || why.why !== "missing") throw why;
    return { answer: "done", code: null, error: null, needs, timedOut: false, tookMs: null };
  }
}

async function compare(id: string, waits: Waits): Promise<Compared> {
  const nothing = { lines: [], cut: false, endings: false, veiled: 0 };
  // Its window is of the first file that waits, which may be another.
  if (!waits.isSure) return { ...nothing, unseen: words().t("agentOneByOne") };
  try {
    return { ...(await differenceOf({ doc: id }, { review: waits.review })), unseen: null };
  } catch (why) {
    return { ...nothing, unseen: said(why) };
  }
}

async function planOf(name: string, to: AgentWhom, from: AgentWhom): Promise<Plan> {
  try {
    return { folders: await skillCopies(name, to, from), unseen: null };
  } catch (why) {
    return { folders: [], unseen: said(why) };
  }
}

function measuring(into: Element) {
  let height: number | null = null;
  const measure = () => {
    const whole = Math.ceil(into.getBoundingClientRect().height);
    const now = Math.min(whole, TALLEST);
    document.body.classList.toggle("taller", whole > TALLEST);
    if (now === height) return;
    height = now;
    resize(now).catch(() => {
      if (height === now) height = null;
    });
  };
  // A page with no height is slowed down, so its first size is measured as it is drawn and not told by this.
  new ResizeObserver(() => height !== null && measure()).observe(into);
  const forget = () => {
    height = null;
  };
  return { measure, forget };
}

export async function start(into: HTMLElement): Promise<void> {
  const page: Page = {
    told: undefined,
    turn: 0,
    read: null,
    refused: null,
    unread: null,
    busy: false,
    to: null,
    period: PERIOD,
    tries: 0,
  };
  const allows = allowed(() => draw());
  const size = measuring(into);
  const now = () => (page.read?.id === page.told?.doc ? page.read : null);
  const trouble = () => page.refused ?? page.unread;
  const drawn = () => {
    if (now() || trouble()) size.measure();
  };
  const act = (id: string) => actionsOf(id, page, allows, { draw, reread, retry, choose });
  const show = openCard(into, act, () => void retry(), drawn);
  const draw = () => {
    const { told, busy } = page;
    if (!told) return;
    const read = now()?.card ?? null;
    const rights = rightsOf(told, allows);
    const plan = plans.of(PLAN);
    const compared = compares.of;
    const why = { trouble: trouble(), partUnread: read && partUnread(read) };
    const unseen = read?.wordsFailed === undefined ? null : said(read.wordsFailed);
    const { editing } = told;
    show({ told, read, ...why, unseen, rights, busy, editing, compared, plan, words: words() });
  };
  let further = Promise.resolve();
  const compares = asking(compare, draw);
  const plans = asking(planOf, draw);
  const lookFurther = async () => {
    const read = now();
    if (!read?.card || !page.told) return;
    const { doc, files } = read.card;
    const differ = rightsOf(page.told, allows).see ? files.filter((one) => isTouched(one) && one.waits) : [];
    compares.keep(differ.map(({ path }) => path));
    for (const { path, state, changedAt, waits } of differ) {
      const since = JSON.stringify([state, page.turn, changedAt, doc.print, waits]);
      if (waits) void compares.want(path, since, read.id, waits);
    }
    if (!page.to) return plans.keep([]);
    const about = [folderOf(doc), page.to, whomOf(doc.level)] as const;
    await plans.want(PLAN, String([...about, page.tries]), ...about);
  };
  const choose = (to: AgentWhom | null) => {
    page.to = to;
    further = lookFurther();
    draw();
  };
  const reads = latest(
    async (id: string) => {
      await allows.ready;
      const card = await readCard(id, { has: allows.has, period: page.period });
      return { id, card };
    },
    (read) => {
      const was = page.read?.id === read.id ? standing(page.read.card) : undefined;
      const state = standing(read.card);
      page.read = read;
      // Registered or taken out from a window of Tisty's own, no document changed and the rows still say it as it was.
      if (was !== undefined && state !== undefined && was !== state) showTree();
      page.unread = null;
      further = lookFurther();
      draw();
    },
    (why) => {
      page.unread = said(why);
      draw();
    },
  );
  const reread = async () => {
    if (page.told) await reads(page.told.doc);
  };
  const retry = async () => {
    page.refused = null;
    page.busy = true;
    if (plans.of(PLAN)?.answer?.unseen) page.tries += 1;
    draw();
    await reread();
    await further;
    page.busy = false;
    draw();
  };
  const look = (told: CardChangedArgs) => {
    if (told.doc !== page.told?.doc) {
      page.refused = null;
      page.to = null;
      page.period = PERIOD;
      compares.keep([]);
      plans.keep([]);
    }
    page.told = told;
    draw();
    void reread();
  };

  // Heard before waiting for anything, since Tisty tells each change once.
  onAsked("look.changed", draw);
  onAsked("card.changed", (told) => {
    page.turn += 1;
    size.forget();
    look(told);
  });
  const { card } = await hello;
  await allows.ready;
  if (page.told) {
    further = lookFurther();
    draw();
  } else if (card) look(card);
}

interface Drawing {
  draw(): void;
  reread(): Promise<void>;
  retry(): Promise<void>;
  choose(to: AgentWhom | null): void;
}

function actionsOf(id: string, page: Page, allows: Allowed, { draw, reread, retry, choose }: Drawing): Actions {
  const refuse = (why: unknown) => {
    page.refused = why instanceof NotGiven ? null : said(why);
    draw();
  };
  // What was refused before says nothing of what they ask now.
  const afresh = <T>(doing: Promise<T>): Promise<T> => {
    if (page.refused !== null) {
      page.refused = null;
      draw();
    }
    return doing;
  };
  // Tisty takes what asks the person only within a second of their click, so it is asked before anything is awaited.
  const ask = async <T extends { readonly answer: Answer }>(question: Promise<T>): Promise<T | null> => {
    page.refused = null;
    page.busy = true;
    draw();
    try {
      const answered = await heard(question);
      await reread();
      showTree();
      return answered.answer === "done" ? answered : null;
    } catch (why) {
      refuse(why);
      return null;
    } finally {
      page.busy = false;
      draw();
    }
  };
  const done = async (question: Promise<{ readonly answer: Answer }>) => (await ask(question)) !== null;
  const fileOf = (path: string): CardFile => {
    const file = page.read?.card?.files.find((one) => one.path === path);
    if (!file) throw new Error("no mirror keeps it");
    return file;
  };
  const settle = async (path: string, side: Side) => {
    const { waits } = fileOf(path);
    if (!waits) throw new Error("it no longer waits");
    return openWaiting(waits, side);
  };
  const withRead = async <T>(
    of: (card: CardRead) => T | null | undefined,
    doing: (one: T) => Promise<{ readonly answer: Answer }>,
  ): Promise<boolean> => {
    const one = page.read?.card && of(page.read.card);
    return one ? done(doing(one)) : false;
  };
  // What they say yes to here is what the hook runs, so the yes for its script is asked for at once.
  const changing = async (question: () => Promise<{ readonly answer: Answer }>) => {
    const { hook: ran } = page.read?.card ?? {};
    const ended = await question();
    if (ran && ended.answer === "done") await approveAgain(ran, allows.has, usedSaid).catch(() => undefined);
    return ended;
  };
  const isLeft = (path: string) => page.read?.card?.files.some((one) => one.path === path && one.isLeft) === true;
  const leave = async (path: string, isLeftNow: boolean) => leaveToThem(id, fileOf(path).place, isLeftNow);
  const shown = async <T>(reading: Promise<T>): Promise<T | null> => {
    try {
      return await afresh(reading);
    } catch (why) {
      refuse(why);
      return null;
    }
  };

  const tell = (doing: Promise<unknown>) => {
    afresh(doing).catch((why: unknown) => refuse(why));
  };
  const counts = latest(
    async (period: Period) => {
      await figuresOf(id, period, allows.has);
      return period;
    },
    (period) => {
      if (page.told?.doc !== id) return;
      page.period = period;
      void reread();
    },
    (why) => refuse(why),
  );
  const docPrint = () => page.read?.card?.doc.print ?? null;
  // Read before, since nothing is awaited between the click and what asks; it is looked at now only when that failed.
  const withKept = async <T>(doing: (kept: Mirrored) => Promise<T>) =>
    doing(page.read?.card?.kept ?? (await keptByMirrors(allows.has)));
  // One place goes after another, so what was done before one failed is told too.
  const turned = async (on: boolean, agent?: string) => {
    try {
      return await withKept((kept) => setSync(allows.has, on, kept, agent));
    } catch (why) {
      await reread();
      throw why;
    }
  };
  const setHere = (here: boolean) =>
    withKept((kept) => {
      const { doc = null, rows = [] } = page.read?.card ?? {};
      return goHere(here, { id, kind: doc?.kind ?? null, rows }, kept);
    });

  return {
    choose,
    allow: (what) => void ask(allows.using(what, async () => ({ answer: "done" }))),
    retry: () => void retry(),
    addLead: (file) => done(allows.using("mirror.out", () => leadTo(file))),
    bringIn: (path) => done(settle(path, "file")),
    overwrite: (path) => done(settle(path, "tisty")),
    putBack: (of) => done(allows.using("history.restore", () => goBackTo(of))),
    copyRule: (to) => done(allows.using("docs.add", () => copyRule(id, to, page.read?.card?.copiesInto?.get(to)))),
    moveSkill: (to) => done(allows.using("docs.organize", () => moveSkills([id], to, page.read?.card?.rows))),
    applyHere: () => done(allows.using("mirror.out", () => setHere(true))),
    takeOutHere: () => done(allows.using("mirror.out", () => setHere(false))),
    settleProposed: (leaning) => withRead((card) => card.proposed, (one) => changing(() => openProposed(one, leaning))),
    agree: () => withRead((card) => card.unagreed, (waits) => openWaiting(waits)),
    goByFolder: () =>
      withRead(
        (card) => card.byFolder,
        (agent) => allows.using("docs.organize", () => goByFolder(id, docPrint(), agent)),
      ),
    keepTheirs: (path) => done(leave(path, true)),
    writeTisty: (path) => done(isLeft(path) ? leave(path, false) : settle(path, "tisty")),
    setHeader: (header) => done(allows.using("docs.organize", () => setHeader(id, docPrint(), header))),
    setTrigger: (trigger) => done(changing(() => allows.using("docs.organize", () => setTrigger(id, docPrint(), trigger)))),
    setSync: (on, agent) => done(allows.using("mirror.out", () => turned(on, agent))),
    edit: (on) => tell(setEditing(on)),
    openHistory: () => tell(allows.using("ui.open", () => openHistory(id))),
    openSettings: () => tell(allows.using("ui.open", openAgentsSettings)),
    copyLink: () => tell(allows.using("ui.copy", () => copyLink(id))),
    registerHook: (script) =>
      withRead(
        (card) => card.hook,
        async ({ hook, seats, known }) => {
          const seat = seats.find((one) => one.script === script);
          if (!seat || !isWhole(hook)) throw new Error("it is no longer as it was");
          const register = () => registerHook(hook, seat, known, { has: allows.has, used: usedSaid(hook) });
          const looking = hook.trigger.agents.some(isDroid) ? () => allows.using("files.read", register) : register;
          return allows.using("mirror.out", () => allows.using("store.own", looking));
        },
      ),
    takeOutHook: (script) =>
      withRead(
        (card) => card.hook,
        async ({ seats, known }) => {
          const seat = seats.find((one) => one.script === script);
          return seat ? takeOutHook(seat, known) : { answer: "declined" };
        },
      ),
    countFrom: (period) => void afresh(counts(period)),
    markCalls: (on) => done(allows.using("store.own", () => setMark(id, markAt(on, new Date())))),
    setEntry: (one, what) => done(agents.setHookEntry(id, one, what)),
    tryHook(ended, distro) {
      const question = tried(id, page.read?.card?.hook?.look?.needs ?? null, distro?.id);
      question.then((one) => one.answer === "done" && ended(one)).catch(() => undefined);
      void ask(question);
    },
    copyOf: (of) => shown(wordsOfCopy(of)),
    async copyText(text) {
      try {
        await afresh(allows.using("ui.copy", () => copyText(text)));
        return true;
      } catch (why) {
        refuse(why);
        return false;
      }
    },
    copyPath: (path) => tell(allows.using("ui.copy", async () => copyPath(fileOf(path)))),
    openMenu: (path, x, y) => tell((async () => openMenu(fileOf(path), x, y))()),
  };
}

const into = document.getElementById("root");
if (into) void start(into);
