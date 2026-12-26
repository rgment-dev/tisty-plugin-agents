import type { HookEvent, HookTools } from "tisty-api";
import { each, made, place, say } from "../../sdk/draw.ts";
import type { HookAgent } from "../core/coming.ts";
import { isShort, onTools, SHORT_ON_EVERY_TOOL } from "../core/hook-rules.ts";
import {
  HOOK_EVENTS,
  HOOK_TOOLS,
  SECONDS_AT_MOST,
  type Trigger,
  toChooseFrom,
} from "../core/trigger.ts";
import type { Speech } from "../words/index.ts";
import type { Now } from "./actions.ts";
import { eventNamed, toolsNamed } from "./saying/hooks.ts";

export type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** A field under its name, with what is said of it below. */
export function field(of: Field) {
  const name = made("span");
  const hint = made("small");
  const one = made("label", { className: "field" }, name, of);
  return (label: string, said = "", tone: "" | "amber" | "red" = ""): HTMLElement => {
    say(name, label);
    say(hint, said);
    hint.className = tone;
    place(one, [name, of, said ? hint : null]);
    return one;
  };
}

export interface Answers {
  readonly cancel: string;
  readonly save: string;
  readonly maySave: boolean;
}

/**
 * What is asked from how something is now. When that changes meanwhile it starts again from there: saved as it was, it would
 * undo what changed.
 */
export function asked<F>(make: (from: F, now: Now) => (now: Now) => HTMLElement) {
  const draw = each(
    ([from]: readonly [F, Now]) => JSON.stringify(from),
    ([from, first]) => {
      const form = make(from, first);
      return ([, now]) => form(now);
    },
  );
  return (from: F | null, now: Now): HTMLElement | null =>
    draw(from === null ? [] : [[from, now]])[0] ?? null;
}

const LINES: readonly string[] = ["text", "number"];

/** What is asked, over its two buttons. Tisty lets no page send a form, so it is a click or Enter in a line that saves. */
export function answers(cancel: () => void, save: () => void) {
  const no = made("button", { type: "button", onclick: cancel });
  const yes = made("button", { type: "button", className: "main", onclick: save });
  const foot = made("div", { className: "actions" }, no, yes);
  const one = made("div", {
    className: "ask",
    onkeydown: (pressed: KeyboardEvent) => {
      const isLine = pressed.target instanceof HTMLInputElement && LINES.includes(pressed.target.type);
      if (pressed.key !== "Enter" || pressed.isComposing || !isLine || yes.disabled) return;
      pressed.preventDefault();
      save();
    },
  });
  return (now: Answers, ...inside: readonly (Element | null)[]): HTMLElement => {
    say(no, now.cancel);
    say(yes, now.save);
    yes.disabled = !now.maySave;
    place(one, [...inside, foot]);
    return one;
  };
}

const optionsFor = <T extends string>(all: readonly T[]) => {
  const options = all.map((value) => made("option", { value }));
  return {
    options,
    draw: (said: (value: T) => string) =>
      all.forEach((value, at) => {
        say(options[at], said(value));
      }),
  };
};

/** When a hook runs, asked the same way for a new one and for one already there. */
export function triggerFields(changed: () => void) {
  let picked: Trigger | null = null;
  const set = (part: Partial<Trigger>) => {
    if (!picked) return;
    picked = { ...picked, ...part };
    changed();
  };
  const [events, tools] = [optionsFor(HOOK_EVENTS), optionsFor(HOOK_TOOLS)];
  const event = made(
    "select",
    { onchange: () => set({ event: event.value as HookEvent }) },
    ...events.options,
  );
  const family = made(
    "select",
    { onchange: () => set({ tools: family.value as HookTools }) },
    ...tools.options,
  );
  const seconds = made("input", {
    type: "number",
    min: "1",
    max: String(SECONDS_AT_MOST),
    oninput: () => set({ timeoutSeconds: Number(seconds.value) }),
  });
  const [when, around, most] = [field(event), field(family), field(seconds)];
  const legend = made("legend");
  const agents = each(
    ({ id }: HookAgent) => id,
    ({ id }) => {
      const flip = () => {
        const now = picked?.agents ?? [];
        set({ agents: box.checked ? [...now, id] : now.filter((one) => one !== id) });
      };
      const box = made("input", { type: "checkbox", onchange: flip });
      const name = made("span");
      const one = made("label", {}, box, name);
      return (now: HookAgent) => {
        say(name, now.name);
        box.checked = picked?.agents.includes(id) ?? false;
        return one;
      };
    },
  );
  const all = made("fieldset", { className: "checks" });
  return {
    get picked() {
      return picked;
    },
    start(from: Trigger) {
      picked = from;
      seconds.value = String(from.timeoutSeconds);
    },
    draw(known: readonly HookAgent[], words: Speech): readonly (HTMLElement | null)[] {
      if (!picked) return [];
      const { t, fill } = words;
      events.draw((one) => eventNamed(one, words));
      tools.draw((one) => toolsNamed(one, words));
      event.value = picked.event;
      family.value = picked.tools;
      say(legend, t("agentHookAgents"));
      place(all, [legend, ...agents(toChooseFrom(known, picked.agents))]);
      return [
        when(t("agentHookWhen")),
        onTools(picked.event) ? around(t("agentHookTools")) : null,
        most(
          t("agentHookTimeout"),
          isShort(picked) ? fill("agentHookShortOnEveryTool", String(SHORT_ON_EVERY_TOOL)) : "",
          "amber",
        ),
        all,
      ];
    },
  };
}
