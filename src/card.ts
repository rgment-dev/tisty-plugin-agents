import type {
  AgentPlace,
  AgentWaits,
  AgentWhom,
  Answer,
  CardChangedArgs,
  HookTried,
  MeterPeriod,
} from "tisty-api";
import { hello, onAsked, Refused, saidOf } from "../sdk/bridge.ts";
import * as agents from "./api/agents.ts";
import { copyLink, copyPath, copyText, openMenu, readCard, resize, setEditing } from "./api/card.ts";
import { goBackTo, copyText as wordsOfCopy } from "./api/copies.ts";
import { copyRule, type Known, moveSkill, setHeader } from "./api/founding.ts";
import { openAgentsSettings, openHistory } from "./api/docs.ts";
import { keptByMirrors, PausedByThem } from "./api/mirrors.ts";
import { type Allowed, allowed, NotGiven } from "./api/permissions.ts";
import { openProposal, openWaiting } from "./api/reviews.ts";
import { asking } from "./core/asking.ts";
import { type CardRead, type Compared, isReviewed, type Plan, rightsOf } from "./core/card.ts";
import type { FileCopy } from "./core/copies.ts";
import { latest } from "./core/latest.ts";
import type { Mirrored } from "./core/mirrors.ts";
import { touched, whomOf } from "./core/places.ts";
import { type Side, waitsAt } from "./core/settling.ts";
import { folderOf, headOf } from "./core/skill-head.ts";
import { heard, Unasked } from "./core/unasked.ts";
import { showTree } from "./handlers/show-tree.ts";
import type { Actions, Now } from "./ui/actions.ts";
import { openCard } from "./ui/card.ts";
import { wordsIn } from "./words/index.ts";

const TALLEST = 2400;
const PLAN = "plan";
const LACKS_PLACE: readonly string[] = ["unapproved", "denied"];
const PERIOD: MeterPeriod = "change";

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
  period: MeterPeriod;
  /** How many times what that would change has been asked again after it could not be known. */
  tries: number;
}

const words = () => wordsIn(document.documentElement.lang);
const said = (why: unknown): string => {
  if (why instanceof Unasked) return words().t("whyUnasked");
  if (why instanceof PausedByThem) return words().t("whyPausedByThem");
  return saidOf(why, { timeout: words().t("whyLate") }) ?? words().t("whyLost");
};

const hidesSecret = (why: unknown): boolean =>
  why instanceof Refused &&
  why.data !== undefined &&
  "cause" in why.data &&
  why.data.cause === "secret";
const unreadSaid = (why: unknown): string =>
  hidesSecret(why) ? words().t("whySecret") : said(why);
const outsideSaid = (why: unknown): string =>
  hidesSecret(why) ? words().t("whySecretOutside") : said(why);

function partUnread({ bodyFailed, hookFailed }: CardRead): Now["partUnread"] {
  if (bodyFailed !== undefined) return { what: "agentWordsUnread", why: said(bodyFailed) };
  return hookFailed === undefined ? null : { what: "agentHookUnread", why: said(hookFailed) };
}

/** Tisty asks nothing of a script that nothing here runs. That ends as any other try: saying which kind it is. */
async function tried(id: string, needs: string | null, distro?: string): Promise<HookTried> {
  try {
    return await agents.runHook(id, distro);
  } catch (why) {
    if (!needs || distro || !(why instanceof Refused) || why.why !== "missing") throw why;
    return { answer: "done", code: null, error: null, needs, timedOut: false, tookMs: null };
  }
}

async function compare(id: string, { path, state }: AgentPlace): Promise<Compared> {
  const nothing: Compared = { lines: [], cut: false, whole: null, unseen: null };
  try {
    if (state.kind === "unproven") return { ...nothing, whole: await agents.fileOf(id, path) };
    const { items, more } = await agents.diffOf(id, path);
    return { ...nothing, lines: items, cut: more };
  } catch (why) {
    return { ...nothing, unseen: outsideSaid(why) };
  }
}

async function planOf(name: string, to: AgentWhom, from: AgentWhom): Promise<Plan> {
  try {
    return { folders: await agents.planOf(name, to, from), unseen: null };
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
    const unseen = read?.changesFailed === undefined ? null : said(read.changesFailed);
    const { editing } = told;
    show({ told, read, ...why, unseen, rights, busy, editing, compared, plan, words: words() });
  };
  let further = Promise.resolve();
  const compares = asking(compare, draw);
  const plans = asking(planOf, draw);
  const lookFurther = async () => {
    const read = now();
    if (!read?.card || !page.told) return;
    const { doc } = read.card;
    const differ = rightsOf(page.told, allows).see ? doc.places.filter(touched) : [];
    compares.keep(differ.map(({ path }) => path));
    for (const place of differ) {
      const { path, state, changedAt } = place;
      const since = JSON.stringify([state, page.turn, changedAt, doc.print]);
      void compares.want(path, since, read.id, place);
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
      const seesHooks = allows.has("agents.hooks");
      const seesWaiting = allows.has("agents.resolve");
      const seesReviews = allows.has("reviews.read");
      const card = await readCard(id, { seesHooks, seesWaiting, seesReviews, has: allows.has, period: page.period });
      return { id, card };
    },
    (read) => {
      const was = page.read?.id === read.id ? page.read.card?.hook?.look.state : undefined;
      const state = read.card?.hook?.look.state;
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
  const refuse = (why: unknown, refusedSaid = said) => {
    page.refused = why instanceof NotGiven ? null : refusedSaid(why);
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
  const ask = async <T extends { readonly answer: Answer }>(
    question: Promise<T>,
    refusedSaid = said,
  ): Promise<T | null> => {
    page.refused = null;
    page.busy = true;
    draw();
    try {
      const answered = await heard(question);
      await reread();
      showTree();
      return answered.answer === "done" ? answered : null;
    } catch (why) {
      refuse(why, refusedSaid);
      return null;
    } finally {
      page.busy = false;
      draw();
    }
  };
  const done = async (question: Promise<{ readonly answer: Answer }>, refusedSaid = said) =>
    (await ask(question, refusedSaid)) !== null;
  const waitsIn = (path: string) => {
    const { doc, kept } = page.read?.card ?? {};
    const at = doc?.places.find((one) => one.path === path);
    return at && kept && allows.has("reviews.read") ? waitsAt(at, id, kept.files) : null;
  };
  const keepSide = (path: string, side: Side) => {
    const waits = waitsIn(path);
    return waits ? openWaiting(side, waits) : agents.keep(id, path, side);
  };
  // Tisty asks for each file, and a yes makes room for the next question only when it comes at once.
  const overwriteAll = async ([first, ...rest]: readonly [string, ...string[]], back: string[]) => {
    const waits = waitsIn(first);
    if (waits) return openWaiting("tisty", waits);
    let answered = await agents.keep(id, first, "tisty");
    if (answered.answer === "done") back.push(first);
    for (const path of rest) {
      if (answered.answer !== "done") break;
      try {
        answered = await heard(agents.keep(id, path, "tisty"));
      } catch (why) {
        await reread();
        throw why;
      }
      if (answered.answer === "done") back.push(path);
    }
    return answered;
  };
  const shown = async <T>(reading: Promise<T>): Promise<T | null> => {
    try {
      return await afresh(reading);
    } catch (why) {
      refuse(why, unreadSaid);
      return null;
    }
  };

  const tell = (doing: Promise<unknown>) => {
    afresh(doing).catch((why: unknown) => refuse(why));
  };
  const counts = latest(
    async (period: MeterPeriod) => {
      await agents.metersOf(period);
      return period;
    },
    (period) => {
      if (page.told?.doc !== id) return;
      page.period = period;
      void reread();
    },
    (why) => refuse(why),
  );
  const docPrint = (): string => page.read?.card?.doc.print ?? "";
  const printOf = (what: AgentWaits): string | null => {
    const card = page.read?.card;
    if (what === "apart") return docPrint();
    if (what === "unagreed") return card?.changes?.unagreed?.print ?? docPrint();
    return card?.doc.proposal?.print ?? null;
  };
  // Read before, since nothing is awaited between the click and what asks; it is looked at now only when that failed.
  const withKept = async <T>(doing: (kept: Mirrored) => Promise<T>) =>
    doing(page.read?.card?.kept ?? (await keptByMirrors(allows.has)));
  // One place goes after another, so what was done before one failed is told too.
  const turned = async (on: boolean, agent?: string) => {
    try {
      return await withKept((kept) => agents.setSync(on, agent, kept));
    } catch (why) {
      await reread();
      throw why;
    }
  };
  const copyAt = (path: string, copy: number) => page.read?.card?.copies.get(path)?.get(copy);
  // Tisty asks for the one that fits the file, and only it knows which.
  const mayGoBack = () => ["history.restore", "mirror.out", "mirror.obeyed"].every(allows.has);
  const goBack = async (path: string, one: FileCopy) => {
    const { was } = one;
    if (was === null) return goBackTo(one);
    if (!mayGoBack()) return agents.putBack(id, path, was);
    try {
      return await goBackTo(one);
    } catch (why) {
      // Nobody gave that place to be written yet, and the call of before asks about the file alone.
      if (why instanceof Refused && LACKS_PLACE.includes(why.why)) return agents.putBack(id, path, was);
      throw why;
    }
  };
  const known = (): Known => ({ has: allows.has, rows: page.read?.card?.rows });
  const headTrouble = () => {
    const { doc, body } = page.read?.card ?? {};
    const head = doc && headOf(doc, body ?? null);
    return head ? head.trouble : "missing";
  };
  const setHere = (here: boolean) =>
    withKept((kept) => agents.setHere(id, here, page.read?.card?.doc, kept));

  return {
    choose,
    allow: (what) => void ask(allows.using(what, async () => ({ answer: "done" }))),
    retry: () => void retry(),
    addLead: () => done(allows.using("agents.write", () => agents.addLead())),
    bringIn: (path) => done(keepSide(path, "file"), outsideSaid),
    async overwrite(paths) {
      const back: string[] = [];
      await ask(overwriteAll(paths, back));
      return back;
    },
    putBack(path, copy) {
      const one = copyAt(path, copy);
      return done(one ? goBack(path, one) : agents.putBack(id, path, copy));
    },
    copyRule: (to) => done(allows.using("agents.write", () => copyRule(id, to, page.read?.card?.copiesInto?.get(to)))),
    moveSkill: (to) => done(allows.using("agents.write", () => moveSkill(id, to, known()))),
    applyHere: () => done(allows.using("agents.write", () => setHere(true))),
    takeOutHere: () => done(allows.using("agents.write", () => setHere(false))),
    resolve(what, leaning) {
      const { doc, review } = page.read?.card ?? {};
      if (what === "proposal" && doc?.proposal && isReviewed(doc))
        return done(openProposal(id, doc.proposal, review, leaning));
      const print = printOf(what);
      return print === null ? Promise.resolve(false) : done(agents.resolveChange(id, what, print, leaning));
    },
    keepTheirs: (path) => done(keepSide(path, "theirs")),
    writeTisty: (path) => done(keepSide(path, "tisty")),
    setHeader: (header) => done(allows.using("agents.write", () => setHeader(id, docPrint(), header, headTrouble(), allows.has))),
    setTrigger: (trigger) => done(allows.using("agents.write", () => agents.setTrigger(id, docPrint(), trigger))),
    setSync: (on, agent) => done(allows.using("agents.write", () => turned(on, agent))),
    edit: (on) => tell(setEditing(on)),
    openHistory: () => tell(allows.using("ui.open", () => openHistory(id))),
    openSettings: () => tell(allows.using("ui.open", openAgentsSettings)),
    copyLink: () => tell(allows.using("ui.copy", () => copyLink(id))),
    setHook: (on, distro) => done(agents.setHook(id, on, distro?.id)),
    countFrom: (period) => void afresh(counts(period)),
    markMeter: (on) => done(agents.setMeterMark(id, on)),
    setEntry: (one, what) => done(agents.setHookEntry(id, one, what)),
    tryHook(ended, distro) {
      const question = tried(id, page.read?.card?.hook?.look.needs ?? null, distro?.id);
      question.then((one) => one.answer === "done" && ended(one)).catch(() => undefined);
      void ask(question);
    },
    fileOf(path, copy) {
      const one = copy === undefined ? undefined : copyAt(path, copy);
      return shown(one ? wordsOfCopy(one) : agents.fileOf(id, path, copy));
    },
    async hookIn(distro) {
      try {
        return await afresh(agents.hookOf(id, distro.id));
      } catch (why) {
        refuse(why);
        return null;
      }
    },
    async copyText(text) {
      try {
        await afresh(allows.using("ui.copy", () => copyText(text)));
        return true;
      } catch (why) {
        refuse(why);
        return false;
      }
    },
    copyPath: (path) => tell(allows.using("ui.copy", () => copyPath(path))),
    openMenu: (path, x, y) => tell(openMenu(path, x, y)),
  };
}

const into = document.getElementById("root");
if (into) void start(into);
