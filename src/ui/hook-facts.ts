import { each, made, place } from "../../sdk/draw.ts";
import type { Came } from "../core/came.ts";
import type { Hooked } from "../core/card.ts";
import type { HookEntry } from "../core/hook-entries.ts";
import { type Figures, hasRun } from "../core/hook-figures.ts";
import type { Distro, Hook } from "../core/hook-links.ts";
import { asks, keptOutOf, lacksFolder, missedBy, type Seat, type SeatState, type Stand } from "../core/hook-seats.ts";
import type { Trigger } from "../core/trigger.ts";
import { stamped } from "../words/format.ts";
import type { Speech } from "../words/index.ts";
import type { Now, With } from "./actions.ts";
import { figuresDenied } from "./allowing.ts";
import { hookEntry } from "./hook-entry.ts";
import { hookScore } from "./hook-score.ts";
import { hookTry } from "./hook-try.ts";
import { button, fact, line, readOnly, sometimes } from "./parts.ts";
import { syncsOf } from "./saying/facts.ts";
import { seatSaid, standsSaid, warningsOf } from "./saying/hooks.ts";
import { placeSaid } from "./saying/places.ts";

/** The assistant that runs a hook only once it is approved in it too. */
const ASKS_THERE_TOO = "codex";

type InDistro = Seat & { readonly distro: Distro };
const isInDistro = (seat: Seat): seat is InDistro => seat.distro !== null;

function placed(one: Stand, words: Speech): HTMLElement {
  const byHand = one.state === "there" && one.agent === ASKS_THERE_TOO;
  return made(
    "li",
    {},
    made("span", { className: "name" }, one.name),
    made("span", {}, " · ", standsSaid(one, words)),
    ...(one.path ? [made("code", {}, placeSaid(one.path))] : []),
    ...(byHand ? [made("small", { className: "amber" }, words.t("agentGroupHooksCodex"))] : []),
  );
}

/** Why some assistant does not run it, told before anybody asks. */
function missedPlaces() {
  const label = made("dt", { className: "unseen" });
  const places = made("ul");
  const one = made("div", { className: "checked" }, label, made("dd", {}, places));
  return (all: readonly Stand[], words: Speech): HTMLElement => {
    readOnly(label, [words.t("agentHookVerify")]);
    readOnly(
      places,
      all.map((at) => placed(at, words)),
    );
    return one;
  };
}

const TRIED: readonly SeatState[] = ["registered", "waiting", "changed"];

function checked(tools: With) {
  const label = made("dt", { className: "unseen" });
  const warnings = made("div");
  const places = made("ul");
  const says = made("dd");
  const one = made("div", { className: "checked" }, label, says);
  const tries = sometimes<[Seat, Trigger, Now], HTMLElement>(() => {
    const draw = hookTry(tools);
    return ([seat, { event }, now]) => draw(seat, event, now);
  });
  return (seat: Seat, hook: Hook, now: Now): HTMLElement => {
    const { rights, words } = now;
    const { trigger } = hook;
    readOnly(label, [words.t("agentHookVerify")]);
    readOnly(
      warnings,
      warningsOf(hook, words).map((said) => line(said, "amber")),
    );
    readOnly(
      places,
      seat.stands.map((at) => placed(at, words)),
    );
    place(says, [warnings, places, tries(trigger && rights.tries && TRIED.includes(seat.state) ? [seat, trigger, now] : null)]);
    return one;
  };
}

/** Where a hook runs, this computer or one of its distros: whether it does, and its check once asked for. */
function seated(distro: Distro | undefined, tools: With) {
  const { act } = tools;
  let script = "";
  const verify = button("link", () => (fold.open ? fold.close() : fold.show(true)));
  const fold = tools.fold<true>(verify.one);
  const register = button("link", () => void act.registerHook(script));
  const leave = button("link", () => void act.takeOutHook(script));
  const row = fact();
  const check = sometimes<[Seat, Hook, Now], HTMLElement>(() => {
    const draw = checked(tools);
    return ([seat, hook, now]) => draw(seat, hook, now);
  });
  const misses = missedPlaces();
  return (seat: Seat, { hook, lacksProgram }: Hooked, now: Now): readonly (HTMLElement | null)[] => {
    const { rights, busy, words } = now;
    ({ script } = seat);
    const missed = missedBy(seat);
    const told = [...missed, ...keptOutOf(seat)];
    const isOpen = fold.open !== null;
    return [
      row(
        {
          label: distro ? words.fill("agentHookInDistro", distro.name) : words.t("agentHookSeatHere"),
          value:
            seat.state === "waiting" && !rights.knows
              ? words.t("agentHookUnknown")
              : seatSaid(seat, hook, { missed, lacksProgram }, words),
          opened: isOpen || told.length > 0,
        },
        rights.register && (asks(seat) || (isOpen && lacksFolder(seat)))
          ? register.draw({ label: words.t("agentHookRegister"), disabled: busy })
          : null,
        verify.draw({ label: words.t("agentHookVerify"), expanded: isOpen }),
        rights.hooks && seat.isIn
          ? leave.draw({ label: words.t("agentHookUnregister"), disabled: busy })
          : null,
      ),
      check(isOpen ? [seat, hook, now] : null),
      !isOpen && told.length > 0 ? misses(told, words) : null,
    ];
  };
}

function cameSaid({ via, at }: Came, words: Speech): string {
  const when = stamped(words, at);
  return via
    ? words.fill("agentHookCame", via, when)
    : words.fill("agentHookCameSomeone", "", when);
}

/** How it has run, or what the person has to allow for that to be told. */
function ranRows(tools: With) {
  const none = fact();
  const score = sometimes<[Hooked, Figures, Trigger, Now], HTMLElement>(() => {
    const draw = hookScore(tools);
    return ([hook, figures, { event }, now]) => draw(hook, { figures, event, words: now.words }, now);
  });
  return (hook: Hooked, now: Now): HTMLElement | null => {
    const { t } = now.words;
    const { figures, hook: { trigger } } = hook;
    if (!trigger) return null;
    const graded = score(figures && hasRun(figures) ? [hook, figures, trigger, now] : null);
    if (graded) return graded;
    const value = figures ? t("hookScoreNone") : figuresDenied(now);
    return value === null ? null : none({ label: t("hookScoreLabel"), value });
  };
}

export function hookFacts(tools: With) {
  const alone = fact();
  const here = seated(undefined, tools);
  const distros = each(
    ({ distro }: InDistro) => distro.id,
    ({ distro }) => {
      const draw = seated(distro, tools);
      return (seat: InDistro, hooked: Hooked, now: Now) => draw(seat, hooked, now);
    },
  );
  const came = fact();
  const ran = ranRows(tools);
  const entries = each(
    ({ agent, path, aside }: HookEntry) => `${agent}:${path}:${aside}`,
    (one) => hookEntry(one, tools),
  );
  return (now: Now): readonly (HTMLElement | null)[] => {
    const { read, words } = now;
    const { hook } = read;
    const { t } = words;
    if (!hook) {
      const isUnknown = read.here === "applied" && !read.isOff;
      return isUnknown ? [] : [alone({ label: t("agentHookSeatHere"), value: syncsOf(read, words) })];
    }
    const { came: from, entries: own, seats } = hook;
    const [seat, ...others] = seats;
    return [
      ...here(seat, hook, now),
      ...distros(others.filter(isInDistro), hook, now).flat(),
      from ? came({ label: t("agentHookCameLabel"), value: cameSaid(from, words) }) : null,
      ran(hook, now),
      ...entries(own, now),
    ];
  };
}
