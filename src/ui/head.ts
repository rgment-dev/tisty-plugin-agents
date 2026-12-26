import type { AgentDoc, AgentPlace } from "tisty-api";
import { each, made, place, say } from "../../sdk/draw.ts";
import { mayPause, readsAsMemory, worstOf } from "../core/standing.ts";
import type { Speech, Word } from "../words/index.ts";
import type { Now, With } from "./actions.ts";
import { glyph } from "./icons.ts";
import { button, readOnly } from "./parts.ts";
import { type Pill, pill, stateOf } from "./pill.ts";

const KIND: Record<AgentDoc["kind"], Word> = {
  rule: "agentRule",
  skill: "agentSkill",
  memory: "agentMemory",
  hook: "agentHook",
};

const whoseOf = ({ kind, levelName }: AgentDoc, { t }: Speech): string =>
  levelName ?? t(kind === "rule" ? "agentForAll" : "agentGlobal");

function pillsOf(doc: AgentDoc, words: Speech): Pill[] {
  const state = worstOf(doc.places);
  const { t } = words;
  return [
    { words: t(readsAsMemory(doc) ? "agentMemory" : KIND[doc.kind]), tone: "purple" },
    ...(doc.kind === "skill" ? [] : [{ words: whoseOf(doc, words), tone: "quiet" } as const]),
    ...(state ? [stateOf(state, words)] : []),
    ...(doc.proposal
      ? [{ words: t("agentProposalPill"), tone: "purple", icon: "pencil" } as const]
      : []),
  ];
}

/** Whose the file is when nobody edits it here, or null. */
function onlyRead({ kind, here, levelName }: AgentDoc, { t, fill }: Speech): string | null {
  if (kind === "memory")
    return levelName ? fill("agentReadOnlyMemory", levelName) : t("agentReadOnlyAgent");
  return here === "other-computer" ? t("agentReadOnlyElsewhere") : null;
}

function noteOf({ kind, here }: AgentDoc, { t }: Speech): string {
  if (kind !== "memory") return "";
  const isHere = here !== "other-memory" && here !== "other-computer";
  return [t("agentMemoryOwn"), ...(isHere ? [t("agentMemoryRules")] : [])].join(" ");
}

const isOff = ({ state }: AgentPlace): boolean => state.kind === "off";

/** What the person can do with the file whatever it says. */
function buttons({ act }: With) {
  const edit = button("action", () => act.edit(true), "pencil");
  const done = button("action", () => act.edit(false), "done");
  const seeOlder = button("action", () => act.openHistory(), "history");
  const link = button("action", () => act.copyLink(), "link");
  const kept = made("span", { className: "only-read" });
  const pauses = each(
    ({ path, state }: AgentPlace) => `${path}:${state.kind === "off"}`,
    (one) => {
      const turn = () => void act.setSync(isOff(one), one.agent);
      const drawn = button("action", turn, isOff(one) ? "refresh" : "pause");
      return (now: AgentPlace, isOnly: boolean, { fill }: Speech, busy: boolean) => {
        const word: Word = isOff(now)
          ? isOnly
            ? "agentResumeSync"
            : "agentResume"
          : isOnly
            ? "agentPauseSync"
            : "agentPause";
        return drawn.draw({ label: fill(word, now.name), disabled: busy });
      };
    },
  );
  const one = made("div", { className: "actions" });
  one.role = "group";
  return ({ read, rights, busy, editing, words }: Now): HTMLElement => {
    const { doc } = read;
    const { t } = words;
    const shut = onlyRead(doc, words);
    const turned = doc.kind === "skill" ? [] : doc.places.filter((each) => mayPause(doc, each));
    const turning = editing ? done : edit;
    one.ariaLabel = t("agentCardActions");
    readOnly(kept, shut ? [glyph("lock", 13), shut] : []);
    place(one, [
      shut || rights.isLocked
        ? null
        : turning.draw({ label: t(editing ? "agentDoneEditing" : "agentEdit"), disabled: busy }),
      shut ? kept : null,
      rights.open ? seeOlder.draw({ label: t("agentFileHistory") }) : null,
      rights.copy ? link.draw({ label: t("copyLink") }) : null,
      ...(rights.spread ? pauses(turned, doc.places.length === 1, words, busy) : []),
    ]);
    return one;
  };
}

/** What the document is, whom it is for and how it stands, with what can be done with it. */
export function head(tools: With) {
  const pills = each((one: Pill) => `${one.tone}:${one.icon ?? ""}`, pill);
  const row = made("div", { className: "pills" });
  const title = made("h2");
  const about = made("p");
  const note = made("p");
  const acts = buttons(tools);
  const one = made("header");
  return (now: Now): HTMLElement => {
    const { doc } = now.read;
    say(title, doc.label);
    say(about, doc.own.about ?? "");
    say(note, noteOf(doc, now.words));
    place(row, pills(pillsOf(doc, now.words)));
    place(one, [
      row,
      title,
      about.textContent ? about : null,
      note.textContent ? note : null,
      acts(now),
    ]);
    return one;
  };
}
