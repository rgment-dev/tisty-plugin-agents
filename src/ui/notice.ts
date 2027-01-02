import { each, made, place, say } from "../../sdk/draw.ts";
import { glyph } from "./icons.ts";
import { compared, type Sides } from "./lines.ts";
import { button, line, readOnly } from "./parts.ts";

interface Choice {
  readonly label: string;
  readonly disabled: boolean;
  press(): void;
}

/** Something else the change does or brings, between what it is and its lines. */
export type Aside =
  | { readonly title: string; readonly was: string; readonly now: string; readonly lines?: never }
  | {
      readonly title: string;
      readonly lines: readonly { readonly words: string; readonly isQuiet: boolean }[];
      readonly was?: never;
      readonly now?: never;
    };

/** One change, with what it says and the choices the person has on it. */
export interface Change {
  readonly key: string;
  /** The files it is in, when they have to be told apart. */
  readonly files: readonly string[];
  readonly warnings: readonly string[];
  readonly lead: string;
  readonly asides: readonly Aside[];
  readonly sides: Sides | null;
  /** What else happens with a yes, right over the buttons. */
  readonly reaches: readonly string[];
  readonly approve: Choice | null;
  readonly discard: Choice | null;
}

/** A change that waits for the person, whoever made it: a file changed outside Tisty, or an assistant that proposes it. */
export interface Told {
  readonly title: string;
  /** When it was made, as the person reads it, or null when that is not known. */
  readonly at: string | null;
  readonly warnings: readonly string[];
  /** Said once for all the changes, when it is the same of each. */
  readonly lead: string;
  readonly changes: readonly Change[];
}

function chosen(icon: "done" | "close") {
  let press = () => {};
  const drawn = button("action", () => press(), icon);
  return (now: Choice | null): HTMLElement | null => {
    if (!now) return null;
    press = now.press;
    return drawn.draw(now);
  };
}

function said(className = "") {
  const one = made("div", { className });
  return (all: readonly string[]): HTMLElement | null => {
    readOnly(
      one,
      all.map((words) => line(words)),
    );
    return all.length > 0 ? one : null;
  };
}

function asideDrawn(one: Aside): HTMLElement {
  if (one.lines) {
    const lines = one.lines.map(({ words, isQuiet }) => line(words, isQuiet ? "" : "amber"));
    return made("div", { className: "aside" }, line(one.title), ...lines);
  }
  return made(
    "div",
    { className: "aside boxed" },
    line(one.title, "about amber"),
    made("pre", {}, made("del", {}, one.was)),
    made("pre", {}, one.now),
  );
}

function changeDrawn() {
  const files = made("div", { className: "files" });
  const warned = said("amber");
  const lead = made("p");
  const asides = made("div");
  const lines = compared();
  const reached = said("reached");
  const [approve, discard] = [chosen("done"), chosen("close")];
  const buttons = made("div", { className: "actions" });
  const one = made("div", { className: "change" });
  return (now: Change): HTMLElement => {
    const choices = [approve(now.approve), discard(now.discard)];
    readOnly(
      files,
      now.files.map((file) => made("p", {}, made("code", {}, file))),
    );
    say(lead, now.lead);
    readOnly(asides, now.asides.map(asideDrawn));
    place(buttons, choices);
    place(one, [
      now.files.length > 0 ? files : null,
      warned(now.warnings),
      now.lead ? lead : null,
      now.asides.length > 0 ? asides : null,
      now.sides && lines(now.sides),
      reached(now.reaches),
      choices.some((each) => each) ? buttons : null,
    ]);
    return one;
  };
}

/** The box of what waits for a yes or a no, as Tisty draws a proposal. It asks nothing: it is told all it says and does. */
export function notice() {
  const words = made("span");
  const at = made("time");
  const title = made("p", { className: "about" }, glyph("pencil", 14), words, at);
  const warned = said("amber");
  const lead = made("p");
  const changes = each(({ key }: Change) => key, changeDrawn);
  const one = made("section", { className: "notice" });
  return (now: Told): HTMLElement => {
    say(words, now.title);
    say(at, now.at === null ? "" : `· ${now.at}`);
    say(lead, now.lead);
    one.ariaLabel = now.title;
    place(one, [title, warned(now.warnings), now.lead ? lead : null, ...changes(now.changes)]);
    return one;
  };
}
