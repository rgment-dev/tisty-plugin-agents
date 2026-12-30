import { each, made, place, say } from "../../sdk/draw.ts";
import { glyph, type Icon } from "./icons.ts";

export type Tone = "amber" | "red";

/**
 * Says anew in it what is only read. When it comes out the same, what is there stays, with what the person has selected and
 * how far down they are.
 */
export function readOnly(into: Element, inside: readonly (Node | string)[]): void {
  const next = into.cloneNode(false) as Element;
  next.append(...inside);
  if (!into.isEqualNode(next)) into.replaceChildren(...next.childNodes);
}

/** A part that is not always there: gone, it forgets what it knew. */
export function sometimes<T, D>(make: () => (now: T) => D): (now: T | null) => D | null {
  const draw = each<T, D, []>(() => "", make);
  return (now) => draw(now === null ? [] : [now])[0] ?? null;
}

export const line = (words: string, className = ""): HTMLParagraphElement =>
  made("p", { className }, words);

interface Pressed {
  readonly label: string;
  /** How many wait behind it, said after its name. */
  readonly count?: string;
  readonly disabled?: boolean;
  readonly expanded?: boolean;
}

export interface Button {
  readonly one: HTMLButtonElement;
  draw(now: Pressed): HTMLButtonElement;
}

export function button(kind: "action" | "link" | "quiet", onclick: () => void, icon?: Icon): Button {
  const label = made("span");
  const many = made("span", { className: "count" });
  const drawing = icon ? [glyph(icon, 13)] : [];
  const one = made("button", { type: "button", className: kind, onclick }, ...drawing, label);
  return {
    one,
    draw({ label: words, count = "", disabled = false, expanded }) {
      say(label, words);
      say(many, count);
      if (count) one.append(many);
      else many.remove();
      one.disabled = disabled;
      if (expanded !== undefined) one.ariaExpanded = String(expanded);
      return one;
    },
  };
}

/** Something by its name: a link to it, or only the name where the person does not let it be opened. */
export function linked(open: () => void) {
  const link = button("link", open);
  const plain = made("span");
  return (label: string, opens: boolean): HTMLElement => {
    if (opens) return link.draw({ label });
    say(plain, label);
    return plain;
  };
}

export function unread(className: string, retry: () => void) {
  const [what, why] = [made("p"), made("p")];
  const again = button("action", retry, "refresh");
  const one = made("div", { role: "alert" });
  let waited = false;
  return (
    said: { readonly what?: string; readonly why: string },
    busy: boolean,
    label: string,
  ): HTMLElement => {
    one.className = className;
    say(what, said.what ?? "");
    // The same reason a second time is written anew, or whoever hears the page would not know it failed again.
    if (waited && !busy) why.textContent = said.why;
    else say(why, said.why);
    waited = busy;
    place(one, [said.what ? what : null, why, again.draw({ label, disabled: busy })]);
    return one;
  };
}

export interface Told {
  readonly label: string;
  readonly value: string;
  readonly tone?: Tone;
  readonly small?: boolean;
  /** Whether what it opened goes on right below, as part of it. */
  readonly opened?: boolean;
}

export function fact(): (told: Told, ...more: readonly (Element | null)[]) => HTMLElement {
  const label = made("dt");
  const value = made("span");
  const says = made("dd", {}, value);
  const one = made("div", {}, label, says);
  return (told, ...more) => {
    say(label, told.label);
    say(value, told.value);
    value.className = told.tone ?? "";
    one.className = `fact${told.small ? " small" : ""}${told.opened ? " opened" : ""}`;
    place(says, [value, ...more]);
    return one;
  };
}

export const chips = (names: readonly string[]): HTMLElement[] =>
  names.map((name) => made("span", { className: "chip" }, name));
