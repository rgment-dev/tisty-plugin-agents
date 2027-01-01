import type { AgentDoc } from "tisty-api";
import { each, made, place, say } from "../../sdk/draw.ts";
import { readsAsMemory, worstOf } from "../core/standing.ts";
import type { Speech, Word } from "../words/index.ts";
import { mayWrite, type Now, type With } from "./actions.ts";
import { button } from "./parts.ts";
import { type Pill, pill, stateOf, toneOf } from "./pill.ts";

const KIND: Record<AgentDoc["kind"], Word> = {
  rule: "agentRule",
  skill: "agentSkill",
  memory: "agentMemory",
  hook: "agentHook",
};

// A hook says in a row of its own which assistants run it, so its pill says on which computers.
const HOOK_OF: Record<AgentDoc["called"]["of"]["kind"], Word> = {
  mine: "agentHookSeatHere",
  everyone: "agentHookEverywhere",
  other: "agentHookElsewhere",
};

function whoseOf({ kind, called, levelName, missed }: AgentDoc, words: Speech): string | null {
  if (kind === "skill") return null;
  if (kind === "hook") return words.t(HOOK_OF[called.of.kind]);
  if (levelName) return levelName;
  if (kind !== "rule") return words.t("agentGlobal");
  return missed.length > 0
    ? words.fill("agentForAllBut", missed.join(", "))
    : words.t("agentForAll");
}

function pillsOf({ doc, proposed }: Now["read"], words: Speech): Pill[] {
  const state = worstOf(doc.places);
  const whose = whoseOf(doc, words);
  const { t } = words;
  return [
    { words: t(readsAsMemory(doc) ? "agentMemory" : KIND[doc.kind]), tone: "purple" },
    ...(whose ? [{ words: whose, tone: toneOf(doc.level) }] : []),
    ...(state ? [stateOf(state, words)] : []),
    ...(proposed
      ? [{ words: t("agentProposalPill"), tone: "purple", icon: "pencil" } as const]
      : []),
  ];
}

function noteOf({ kind, here }: AgentDoc, { t }: Speech): string {
  if (kind !== "memory") return "";
  const isHere = here !== "other-memory" && here !== "other-computer";
  return [t("agentMemoryOwn"), ...(isHere ? [t("agentMemoryRules")] : [])].join(" ");
}

/** What can be done with the file whatever it says, quiet at the right of what it is. */
function buttons({ act }: With) {
  const edit = button("quiet", () => act.edit(true), "pencil");
  const done = button("quiet", () => act.edit(false), "done");
  const older = button("quiet", () => act.openHistory(), "history");
  const link = button("quiet", () => act.copyLink(), "link");
  const one = made("div", { className: "does", role: "group" });
  return (now: Now): HTMLElement => {
    const { rights, busy, editing, words } = now;
    const { t } = words;
    const turning = editing ? done : edit;
    one.ariaLabel = t("agentCardActions");
    place(one, [
      mayWrite(now)
        ? turning.draw({ label: t(editing ? "agentDoneEditing" : "agentEdit"), disabled: busy })
        : null,
      rights.open ? older.draw({ label: t("agentFileHistory") }) : null,
      rights.copy ? link.draw({ label: t("copyLink") }) : null,
    ]);
    return one;
  };
}

/** What the document is, whom it is for and how it stands, with what can be done with it. */
export function head(tools: With) {
  const pills = each((one: Pill) => `${one.tone}:${one.icon ?? ""}`, pill);
  const all = made("div", { className: "pills" });
  const row = made("div", { className: "above" }, all);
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
    place(all, pills(pillsOf(now.read, now.words)));
    place(row, [all, acts(now)]);
    place(one, [
      row,
      title,
      about.textContent ? about : null,
      note.textContent ? note : null,
    ]);
    return one;
  };
}
