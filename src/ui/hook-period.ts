import type { MeterPeriod } from "tisty-api";
import { isPlacing, made, place, say } from "../../sdk/draw.ts";
import type { Speech, Word } from "../words/index.ts";
import type { With } from "./actions.ts";
import { glyph } from "./icons.ts";

const PERIODS: readonly (readonly [MeterPeriod, Word])[] = [
  ["change", "hookCountChange"],
  ["week", "hookCountWeek"],
  ["month", "hookCountMonth"],
];
const APART = 4;

interface Counting {
  /** From when it counts, as the line of figures says it. */
  readonly since: string;
  readonly period: MeterPeriod;
  readonly isMarked: boolean;
  readonly mayMark: boolean;
  readonly busy: boolean;
}

function option(role: "menuitemradio" | "menuitem", choose: () => void) {
  const label = made("span");
  const tick = made("span", { className: "tick" });
  const one = made("button", { type: "button", role, tabIndex: -1, onclick: choose }, tick, label);
  // One row lit at a time, whether by the pointer or by the keys.
  one.onpointerenter = () => one.focus({ preventScroll: true });
  return { one, label, tick };
}

/** From when the figures of a hook count: the end of their line, which opens what to count. */
export function hookPeriod(tools: With) {
  const { act, redraw } = tools;
  const label = made("span");
  const opener = made("button", { type: "button", className: "since" }, label, glyph("down", 10));
  opener.ariaHasPopup = "menu";
  const fold = tools.fold<true>(opener);
  const choosing = (then: () => void) => () => {
    fold.close();
    then();
  };
  const periods = PERIODS.map(([period, word]) => ({
    period,
    word,
    ...option("menuitemradio", choosing(() => act.countFrom(period))),
  }));
  let isMarked = false;
  const mark = option("menuitem", choosing(() => void act.markMeter(!isMarked)));
  const apart = made("div", { role: "separator" });
  const menu = made("div", { className: "periods", role: "menu" });
  const one = made("span", { className: "counts-since" }, opener);

  const items = () => [...menu.querySelectorAll("button")];
  const show = (last = false) => {
    fold.show(true);
    const all = items();
    const checked = all.find((each) => each.ariaChecked === "true");
    (last ? all.at(-1) : (checked ?? all[0]))?.focus({ preventScroll: true });
  };
  // The card is as tall as what it says, so what goes past it would not be seen.
  const settle = () => {
    const at = opener.getBoundingClientRect();
    const { clientHeight, clientWidth } = document.documentElement;
    const [below, above] = [at.bottom + APART, at.top - APART - menu.offsetHeight];
    const lowest = clientHeight - menu.offsetHeight - APART;
    const wanted = below > lowest && above >= APART ? above : below;
    menu.style.top = `${Math.max(0, Math.min(wanted, lowest))}px`;
    menu.style.right = `${Math.max(APART, clientWidth - at.right)}px`;
  };

  opener.onclick = () => (fold.open ? fold.close() : show());
  opener.onkeydown = (pressed) => {
    if (fold.open || (pressed.key !== "ArrowDown" && pressed.key !== "ArrowUp")) return;
    pressed.preventDefault();
    show(pressed.key === "ArrowUp");
  };
  menu.onkeydown = (pressed) => {
    const all = items();
    const at = all.findIndex((each) => each === document.activeElement);
    const steps: Record<string, number> = {
      ArrowDown: (at + 1) % all.length,
      ArrowUp: (at - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    };
    // Back on its button first, so the key goes on to what comes after it.
    if (pressed.key === "Tab") return fold.close();
    const next = steps[pressed.key];
    if (next === undefined) return;
    pressed.preventDefault();
    all[next]?.focus({ preventScroll: true });
  };
  // Safari gives a button no focus when it is pressed, and the one of now would be lost before the click.
  one.onmousedown = (pressed) => fold.open && pressed.preventDefault();
  one.addEventListener("focusout", ({ relatedTarget }) => {
    if (!fold.open || isPlacing() || one.contains(relatedTarget as Node | null)) return;
    fold.drop();
    queueMicrotask(redraw);
  });

  return (now: Counting, { t, fill }: Speech): HTMLElement => {
    isMarked = now.isMarked;
    say(label, now.since);
    opener.ariaLabel = fill("hookCountSaid", now.since);
    opener.ariaExpanded = String(fold.open !== null);
    opener.disabled = now.busy;
    for (const { period, word, one: each, label: said, tick } of periods) {
      const isChosen = period === now.period;
      say(said, t(word));
      each.ariaChecked = String(isChosen);
      if (isChosen !== tick.hasChildNodes()) tick.replaceChildren(...(isChosen ? [glyph("tick", 12)] : []));
    }
    say(mark.label, t(isMarked ? "hookCountAll" : "hookCountNow"));
    menu.ariaLabel = t("hookCountLabel");
    place(menu, [...periods.map((each) => each.one), ...(now.mayMark ? [apart, mark.one] : [])]);
    place(one, [opener, fold.open ? menu : null]);
    if (fold.open && one.isConnected) settle();
    return one;
  };
}
