import type { AgentDoc, AgentNamed } from "tisty-api";
import { made, place, say } from "../../sdk/draw.ts";
import type { Speech, Word } from "../words/index.ts";
import type { Now, With } from "./actions.ts";
import { glyph } from "./icons.ts";
import { button } from "./parts.ts";

type Here = AgentDoc["here"];
type Told = Exclude<
  Here,
  "applied" | "away" | "hook-waiting" | "hook-registered" | "not-agreed"
>;

const SAID: Record<Told, Word> = {
  waiting: "agentHereWaiting",
  "approved-waiting": "agentHereApprovedWaiting",
  declined: "agentHereDeclined",
  "placed-by-agent": "agentHerePlacedByAgent",
  "other-memory": "agentHereOtherMemory",
  "other-computer": "agentHereOtherComputer",
  apart: "agentHereApart",
  contested: "agentHereContested",
  aside: "agentHereAside",
  newer: "agentHereNewer",
};

const isTold = (here: Here): here is Told => here in SAID;

/** Two documents often share a title, so each is named with whose it is. */
function named({ title, of }: AgentNamed, { fill }: Speech): string {
  if (of.kind === "mine") return fill("agentDocMine", title);
  if (of.kind === "everyone") return fill("agentDocEveryone", title);
  return fill("agentDocOther", title, of.name);
}

const waits = (here: Told): boolean =>
  here === "waiting" || here === "approved-waiting" || here === "contested";

function saidOf(here: Told, { rivals }: AgentDoc, words: Speech): string {
  const all = rivals.map((one) => named(one, words)).join(", ");
  if (all && here === "aside") return words.fill("agentHereOtherRules", all);
  return all && waits(here) ? words.fill("agentHereChoose", all) : words.t(SAID[here]);
}

/** What keeps this computer from writing the document, and what the person can do about it here. */
export function hereNote({ act }: With) {
  const said = made("p", { className: "about" });
  const take = button("action", () => void act.applyHere(), "done");
  const leave = button("action", () => void act.takeOutHere(), "close");
  const settle = button("action", () => void act.goByFolder(), "done");
  const buttons = made("div", { className: "actions" });
  const body = made("div", {}, said);
  const one = made("div", { className: "here", role: "status" }, glyph("alert", 15), body);
  return ({ read, rights, busy, words }: Now): HTMLElement | null => {
    const { doc } = read;
    const { here, rivals, called } = doc;
    if (!isTold(here)) return null;
    const { t, fill } = words;
    const isChoice = rivals.length > 0;
    const mayTake = rights.spread && (waits(here) || here === "declined" || here === "aside");
    const mayLeave = rights.spread && waits(here) && (here !== "contested" || isChoice);
    const thisOne =
      isChoice && here !== "declined"
        ? fill("agentRulesHere", named(called, words))
        : t("agentApplyHere");
    const other =
      rivals.length === 1 ? fill("agentRulesHere", named(rivals[0], words)) : t("agentNotHere");
    const all = [
      mayTake ? take.draw({ label: thisOne, disabled: busy }) : null,
      mayLeave ? leave.draw({ label: other, disabled: busy }) : null,
      here === "apart" && rights.organize && read.byFolder
        ? settle.draw({ label: t("agentSettle"), disabled: busy })
        : null,
    ];
    say(said, saidOf(here, doc, words));
    place(buttons, all);
    place(body, [said, all.some((each) => each) ? buttons : null]);
    return one;
  };
}
