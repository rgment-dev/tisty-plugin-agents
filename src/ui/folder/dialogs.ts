import type { AgentWhom, HookUnfit, HookWarning } from "tisty-api";
import { each, made, place, say } from "../../../sdk/draw.ts";
import { onMac } from "../../../sdk/keys.ts";
import { hookAgentNamed } from "../../core/assistants.ts";
import { skillNameFits } from "../../core/skill-head.ts";
import {
  hookEndings,
  hookNameFits,
  SECONDS,
  settled,
  toChooseFrom,
  triggerFits,
} from "../../core/trigger.ts";
import type { Speech, Word } from "../../words/index.ts";
import type { FoundHook } from "../../core/folder.ts";
import type { FolderNow, FolderWith } from "./actions.ts";
import { answers, field, triggerFields } from "../fields.ts";
import { button, line, readOnly } from "../parts.ts";
import { triggerSaid } from "../saying/hooks.ts";
import { whomFields } from "../whom-ask.ts";

/** What a window shows: its title, and all that goes under it. */
export type Drawn = readonly [title: string, inside: readonly (HTMLElement | null)[]];

const PLAIN = "skill";

export function newSkill({ act, redraw }: FolderWith, everyone: boolean) {
  let to: AgentWhom = "global";
  const think = () => {
    act.choose(skillNameFits(name.value) ? name.value : PLAIN, to);
    redraw();
  };
  const name = made("input", { type: "text", spellcheck: false });
  name.oninput = () => {
    name.value = name.value.toLowerCase();
    think();
  };
  const about = made("input", { type: "text", oninput: redraw });
  const [named, told] = [field(name), field(about)];
  const whom = whomFields((picked) => {
    to = picked;
    think();
  }, think);
  const said = line("");
  const make = () =>
    void act.makeSkill({ name: name.value, about: about.value.trim(), to }, everyone);
  const form = answers(() => act.ask(null), make);
  act.choose(PLAIN, to);
  return ({ busy, plan, words }: FolderNow): Drawn => {
    const { t } = words;
    const isNamed = skillNameFits(name.value);
    say(said, t(everyone ? "skillNewAll" : "skillNewHere"));
    const now = {
      cancel: t("cancel"),
      save: t("skillMake"),
      maySave: !busy && isNamed && about.value.trim() !== "",
    };
    const inside = [
      said,
      named(t("skillName"), t("skillNameHint"), name.value && !isNamed ? "red" : ""),
      told(t("skillAbout"), t("skillAboutHint")),
      ...whom(to, plan?.answer ?? null, busy, words, true),
    ];
    return [t("skillNew"), [form(now, ...inside)]];
  };
}

export function newHook({ act, redraw }: FolderWith, first: FolderNow) {
  const known = first.read.hookAgents;
  const connected = known.filter((one) => one.connected).map((one) => one.id);
  const fields = triggerFields(redraw);
  fields.start({
    event: "before-tool",
    tools: "shell",
    timeoutSeconds: SECONDS,
    agents: connected.length > 0 ? connected : toChooseFrom(known, []).slice(0, 1).map(({ id }) => id),
  });
  const stem = made("input", { type: "text", spellcheck: false });
  stem.oninput = () => {
    stem.value = stem.value.toLowerCase();
    redraw();
  };
  const ending = made(
    "select",
    {},
    ...hookEndings(onMac()).map((value) => made("option", { value }, `.${value}`)),
  );
  const both = made("div", { className: "file-name" }, stem, ending);
  const label = made("span");
  const wrong = made("small", { className: "red" });
  const named = made("div", { className: "field" });
  const said = line("");
  const found = button("link", () => act.ask("found"));
  const only = made("input", { type: "checkbox", checked: true });
  const onlySaid = made("span");
  const hereOnly = made("label", { className: "check" }, only, onlySaid);
  const make = () => {
    const { picked } = fields;
    if (picked)
      void act.makeHook({
        ...settled(picked),
        name: `${stem.value}.${ending.value}`,
        everyone: !only.checked,
      });
  };
  const form = answers(() => act.ask(null), make);
  return ({ read, rights, busy, words }: FolderNow): Drawn => {
    const { t } = words;
    const { picked } = fields;
    const isNamed = hookNameFits(stem.value);
    say(said, t("agentHookNewSaid"));
    say(label, t("agentHookName"));
    say(wrong, stem.value && !isNamed ? t("agentHookNameBad") : "");
    say(onlySaid, t("agentHookHereOnly"));
    stem.placeholder = t("agentHookNameHint");
    stem.ariaLabel = t("agentHookName");
    ending.ariaLabel = t("agentHookKindOf");
    place(named, [label, both, wrong.textContent ? wrong : null]);
    const now = {
      cancel: t("cancel"),
      save: t("agentHookMake"),
      maySave: !busy && isNamed && picked !== null && triggerFits(picked),
    };
    const bring = rights.hooks ? found.draw({ label: t("agentHookBring") }) : null;
    const inside = [said, bring, named, ...fields.draw(read.hookAgents, words), hereOnly];
    return [t("agentHookNew"), [form(now, ...inside)]];
  };
}

const UNFIT: Record<Exclude<HookUnfit, "matcher" | "narrower">, Word> = {
  moment: "agentHookFoundMoment",
  inline: "agentHookFoundInline",
  variable: "agentHookFoundVariable",
  arguments: "agentHookFoundArguments",
  extension: "agentHookFoundExtension",
  missing: "agentHookFoundMissing",
  outside: "agentHookFoundOutside",
  "too-big": "agentHookFoundTooBig",
  "not-text": "agentHookFoundNotText",
  secret: "agentHookFoundSecret",
  "name-bad": "agentHookFoundNameBad",
  "name-taken": "agentHookFoundNameTaken",
};

const WARNS: Record<HookWarning, Word> = {
  "third-party": "agentHookFoundThirdParty",
  speaks: "agentHookFoundSpeaks",
  beside: "agentHookFoundBeside",
};

function unfitSaid({ matcher, fits }: FoundHook, unfit: HookUnfit, { t, fill }: Speech): string {
  const said = matcher ?? "";
  if (unfit === "narrower") return fill("agentHookFoundNarrower", said, fits[0] ?? "");
  if (unfit !== "matcher") return t(UNFIT[unfit]);
  if (fits.length === 0) return fill("agentHookFoundMatcherEmpty", said);
  return fill("agentHookFoundMatcher", said, fits.join(" · "));
}

function saidOf(one: FoundHook, words: Speech): HTMLElement[] {
  const { event, tools, unfit, agents, timeoutSeconds, warns } = one;
  if (unfit) return [line(unfitSaid(one, unfit, words))];
  if (!event || !tools) return [];
  return [
    line(triggerSaid({ event, tools, timeoutSeconds, agents }, words)),
    ...warns.map((warn) => line(words.t(WARNS[warn]), "amber")),
    line(words.fill("agentHookBringTwice", agents.map(hookAgentNamed).join(", ")), "amber"),
  ];
}

/** The hooks already in the files of the assistants, each brought on its own click. */
export function foundHooks({ act }: FolderWith) {
  const said = made("p");
  const none = made("p");
  const rows = each(
    ({ key }: FoundHook) => key,
    ({ key }) => {
      const what = made("code");
      const about = made("div");
      const bring = button("action", () => void act.bringHook(key));
      const one = made("li");
      return (now: FoundHook, busy: boolean, words: Speech): HTMLElement => {
        const mayBring = now.unfit === null && now.event !== null && now.tools !== null;
        say(what, now.name ?? now.command ?? "");
        readOnly(about, saidOf(now, words));
        place(one, [
          what,
          about,
          mayBring ? bring.draw({ label: words.t("agentHookBringIt"), disabled: busy }) : null,
        ]);
        return one;
      };
    },
  );
  const list = made("ul", { className: "found" });
  let backTo: "hook" | null = "hook";
  const back = button("action", () => act.ask(backTo));
  const foot = made("div", { className: "actions" });
  const one = made("div", { className: "ask" });
  return ({ found, rights, busy, words }: FolderNow): Drawn => {
    const { t } = words;
    backTo = rights.add ? "hook" : null;
    say(said, t("agentHookBringSaid"));
    say(none, t("agentHookBringNone"));
    place(list, rows(found ?? [], busy, words));
    place(foot, [back.draw({ label: t("cancel") })]);
    place(one, [said, found?.length === 0 ? none : null, list, foot]);
    return [t("agentHookBring"), [one]];
  };
}
