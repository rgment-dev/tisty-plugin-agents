import type { HookEntry, HookLook, HookPlace } from "tisty-api";
import { each, made, place } from "../../sdk/draw.ts";
import type { Hooked } from "../core/card.ts";
import { type Figures, hasRun } from "../core/hook-figures.ts";
import { asks, type Distro, missedBy, registrable, runs } from "../core/hook-rules.ts";
import { latest } from "../core/latest.ts";
import { stamped } from "../words/format.ts";
import type { Speech } from "../words/index.ts";
import type { Now, With } from "./actions.ts";
import { figuresDenied } from "./allowing.ts";
import { hookEntry } from "./hook-entry.ts";
import { hookScore } from "./hook-score.ts";
import { hookTry } from "./hook-try.ts";
import { button, fact, line, readOnly, sometimes } from "./parts.ts";
import { syncsOf } from "./saying/facts.ts";
import { DISTRO_WORD, seatSaid, standsSaid, warningsOf } from "./saying/hooks.ts";
import { placeSaid } from "./saying/places.ts";

function placed(one: HookPlace, words: Speech): HTMLElement {
  const byHand = one.state === "there" && one.trustedByHand;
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
  return (all: readonly HookPlace[], words: Speech): HTMLElement => {
    readOnly(label, [words.t("agentHookVerify")]);
    readOnly(
      places,
      all.map((at) => placed(at, words)),
    );
    return one;
  };
}

function checked(distro: Distro | undefined, tools: With) {
  const label = made("dt", { className: "unseen" });
  const warnings = made("div");
  const places = made("ul");
  const says = made("dd");
  const one = made("div", { className: "checked" }, label, says);
  const tries = sometimes<[HookLook, Now], HTMLElement>(() => {
    const draw = hookTry(distro, tools);
    return ([{ event }, now]) => draw(event, now);
  });
  return (look: HookLook, now: Now): HTMLElement => {
    const { rights, words } = now;
    const mayTry = rights.hooks && registrable(look.state);
    readOnly(label, [words.t("agentHookVerify")]);
    readOnly(
      warnings,
      warningsOf(look, words).map((said) => line(said, "amber")),
    );
    readOnly(
      places,
      look.places.map((at) => placed(at, words)),
    );
    place(says, [warnings, places, tries(mayTry ? [look, now] : null)]);
    return one;
  };
}

interface Seat {
  readonly label: string;
  readonly value: string;
  readonly look: HookLook;
  readonly missed: readonly HookPlace[];
  readonly registers: boolean;
  readonly leaves: boolean;
}

/** Where a hook runs, this computer or one of its distros: whether it does, and its check once asked for. */
function seat(distro: Distro | undefined, tools: With) {
  const { act, redraw } = tools;
  let there: HookLook | null = null;
  const looks = latest(act.hookIn, (look) => {
    there = look;
    if (look) redraw();
    else fold.close();
  });
  const verify = button("link", () => {
    if (fold.open) return fold.close();
    fold.show(true);
    if (distro) void looks(distro);
  });
  const fold = tools.fold<true>(verify.one);
  const set = async (on: boolean) => {
    const done = await act.setHook(on, distro);
    if (done && fold.open && distro) void looks(distro);
  };
  const register = button("link", () => void set(true));
  const leave = button("link", () => void set(false));
  const told = fact();
  const check = sometimes<[HookLook, Now], HTMLElement>(() => {
    const draw = checked(distro, tools);
    return ([look, now]) => draw(look, now);
  });
  const misses = missedPlaces();
  return (one: Seat, now: Now): readonly (HTMLElement | null)[] => {
    const { rights, busy, words } = now;
    const shown = fold.open ? (distro ? there : one.look) : null;
    return [
      told(
        {
          label: one.label,
          value:
            distro && !one.registers && shown?.state === "registered"
              ? seatSaid(shown, missedBy(shown), words)
              : one.value,
          opened: shown !== null || one.missed.length > 0,
        },
        rights.hooks && (one.registers || (shown && asks(shown)))
          ? register.draw({ label: words.t("agentHookRegister"), disabled: busy })
          : null,
        verify.draw({ label: words.t("agentHookVerify"), expanded: fold.open !== null }),
        rights.hooks && one.leaves
          ? leave.draw({ label: words.t("agentHookUnregister"), disabled: busy })
          : null,
      ),
      check(shown && [shown, now]),
      !shown && one.missed.length > 0 ? misses(one.missed, words) : null,
    ];
  };
}

function cameSaid({ via, at }: NonNullable<HookLook["came"]>, words: Speech): string {
  const when = stamped(words, at);
  return via
    ? words.fill("agentHookCame", via, when)
    : words.fill("agentHookCameSomeone", "", when);
}

/** How it has run, or what the person has to allow for that to be told. */
function ranRows(tools: With) {
  const none = fact();
  const score = sometimes<[Hooked, Figures, Now], HTMLElement>(() => {
    const draw = hookScore(tools);
    return ([hook, figures, now]) =>
      draw(hook, { figures, event: hook.look.event, words: now.words }, now);
  });
  return (hook: Hooked, now: Now): HTMLElement | null => {
    const { t } = now.words;
    const { figures } = hook;
    const graded = score(figures && hasRun(figures) ? [hook, figures, now] : null);
    if (graded) return graded;
    const value = figures ? t("hookScoreNone") : figuresDenied(now);
    return value === null ? null : none({ label: t("hookScoreLabel"), value });
  };
}

export function hookFacts(tools: With) {
  const alone = fact();
  const here = seat(undefined, tools);
  const distros = each(
    ({ id }: HookLook["distros"][number]) => id,
    (distro) => {
      const draw = seat(distro, tools);
      return ({ name, state }, look: HookLook, now: Now) =>
        draw(
          {
            label: now.words.fill("agentHookInDistro", name),
            value: now.words.t(DISTRO_WORD[state]),
            look,
            missed: [],
            registers: state !== "registered",
            leaves: state !== "waiting",
          },
          now,
        );
    },
  );
  const came = fact();
  const ran = ranRows(tools);
  const entries = each(
    ({ agent, path }: HookEntry) => `${agent}:${path}`,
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
    const { look } = hook;
    const missed = missedBy(look);
    const isUnagreed = look.state === "not-agreed" || look.state === "placed-by-agent";
    const stands = isUnagreed ? ({ ...read, here: "not-agreed" } as const) : read;
    const seated: Seat = {
      label: t("agentHookSeatHere"),
      value: registrable(look.state) ? seatSaid(look, missed, words) : syncsOf(stands, words),
      look,
      missed,
      registers: asks(look),
      leaves: runs(look.state),
    };
    return [
      ...here(seated, now),
      ...distros(look.distros, look, now).flat(),
      look.came && came({ label: t("agentHookCameLabel"), value: cameSaid(look.came, words) }),
      registrable(look.state) ? ran(hook, now) : null,
      ...entries(look.originals, now),
    ];
  };
}
