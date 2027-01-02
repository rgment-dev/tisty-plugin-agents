import type { AgentWhom } from "tisty-api";
import { made, place, say } from "../../sdk/draw.ts";
import type { Plan } from "../core/card.ts";
import { whomOf } from "../core/places.ts";
import type { SkillCopy } from "../core/skill-copies.ts";
import type { Speech, Word } from "../words/index.ts";
import type { Now, With } from "./actions.ts";
import { answers } from "./fields.ts";
import type { Fold } from "./folding.ts";
import { chips, readOnly, unread } from "./parts.ts";
import { fileSaid } from "./saying/places.ts";

const CHOICES: readonly { to: AgentWhom; label: Word; said: Word }[] = [
  { to: "global", label: "agentForAll", said: "skillWhomAllSaid" },
  { to: "claude", label: "skillWhomClaude", said: "skillWhomClaudeSaid" },
  { to: "shared", label: "skillWhomShared", said: "skillWhomSharedSaid" },
];

const CHANGE = {
  add: { sign: "+", word: "skillChange+" },
  keep: { sign: "=", word: "skillChange=" },
  leave: { sign: "-", word: "skillChange-" },
} as const;

function planned({ change, folder, readers }: SkillCopy, { t }: Speech): HTMLElement {
  const { sign, word } = CHANGE[change];
  return made(
    "li",
    { className: change },
    made(
      "div",
      {},
      made("span", {}, sign),
      made("code", { title: fileSaid(folder) }, fileSaid(folder)),
    ),
    made("div", { className: "chips" }, ...chips(readers), made("small", {}, t(word))),
  );
}

function choice({ to, label, said }: (typeof CHOICES)[number], pick: () => void) {
  const radio = made("input", { type: "radio", name: "whom", onchange: pick });
  const name = made("span");
  const best = made("small");
  const title = made("span", { className: "name" }, name);
  const about = made("span");
  const one = made("label", {}, radio, made("span", {}, title, about));
  return (picked: AgentWhom, { t }: Speech): HTMLElement => {
    say(name, t(label));
    say(best, t("skillRecommended"));
    place(title, [name, to === "global" ? best : null]);
    say(about, t(said));
    radio.checked = picked === to;
    return one;
  };
}

/** Whom a skill is for, and what each choice would write before anything is. */
export function whomFields(pick: (to: AgentWhom) => void, retry: () => void) {
  const choices = CHOICES.map((one) => choice(one, () => pick(one.to)));
  const legend = made("legend");
  const all = made("fieldset", { className: "whom" }, legend);
  const written = made("p", { className: "about" });
  const none = made("p", { className: "none" });
  const list = made("ul", { className: "plan" });
  const unseen = unread("trouble", retry);
  const shown = ({ folders, unseen: why }: Plan, busy: boolean, { t }: Speech): HTMLElement => {
    if (why) return unseen({ what: t("skillPlanUnread"), why }, busy, t("retry"));
    return folders.length > 0 ? list : none;
  };
  return (
    picked: AgentWhom,
    plan: Plan | null,
    busy: boolean,
    words: Speech,
    isNamed = false,
  ): readonly (HTMLElement | null)[] => {
    say(legend, words.t("agentForWhom"));
    legend.className = isNamed ? "" : "unseen";
    place(all, [legend, ...choices.map((draw) => draw(picked, words))]);
    say(written, words.t("skillWritten"));
    say(none, words.t("skillWrittenNone"));
    readOnly(
      list,
      (plan?.folders ?? []).map((row) => planned(row, words)),
    );
    return [all, written, plan && shown(plan, busy, words)];
  };
}

/** Asks whom a skill that is there is for from now on. */
export function whomAsk({ act }: With, fold: Fold<AgentWhom>) {
  const fields = whomFields((to) => fold.show(to), act.retry);
  const note = made("p", { className: "note" });
  const save = async () => {
    if (fold.open && (await act.moveSkill(fold.open))) fold.close();
  };
  const form = answers(
    () => fold.close(),
    () => void save(),
  );
  return (picked: AgentWhom, { read, busy, plan, words }: Now): HTMLElement => {
    say(note, words.t("skillWhomNote"));
    const isSeen = plan?.isNow === true && plan.answer?.unseen === null;
    return form(
      {
        cancel: words.t("cancel"),
        save: words.t("skillSave"),
        maySave: picked !== whomOf(read.doc.level) && !busy && isSeen,
      },
      ...fields(picked, plan?.answer ?? null, busy, words),
      note,
    );
  };
}
