import type { AgentDoc } from "tisty-api";
import { made, place, say } from "../../sdk/draw.ts";
import { isReviewed } from "../core/card.ts";
import { touched } from "../core/places.ts";
import type { Used } from "../core/used.ts";
import type { Now, With } from "./actions.ts";
import { button } from "./parts.ts";

const isSettledApart = (doc: AgentDoc): boolean =>
  (doc.proposal !== null && !isReviewed(doc)) || doc.here === "not-agreed" || doc.here === "apart";

const hasCopies = ({ read }: Now): boolean => [...read.copies.values()].some((one) => one === null);

const shut = (may: boolean, isGiven: boolean, isUnasked: boolean, { t }: Now["words"]): string[] =>
  may || isUnasked ? [] : [t(isGiven ? "agentChoiceShut" : "agentChoiceDenied")];

/** Why what waits cannot be chosen here, unless the person is still to be asked for it. */
export const shutSaid = ({ rights, words }: Now): string[] =>
  shut(rights.settle, rights.seesSettling, rights.unasked.settle, words);
/** The same of what is proposed to a rule or a skill. */
export const undecidedSaid = ({ rights, words }: Now): string[] =>
  shut(rights.decide, rights.review, rights.unasked.review, words);
/** The same of a file that changed outside. */
export const uncomparedSaid = ({ rights, words }: Now): string[] =>
  rights.see || rights.unasked.see || !rights.choose
    ? shut(rights.choose, rights.see, rights.unasked.see, words)
    : [words.t("agentCompareDenied")];

/** What to allow for the card to tell how much it is used, unless the person is still to be asked for it. */
export const figuresDenied = ({ read, rights, words }: Now): string | null =>
  read.figuresDenied && !rights.unasked.figures ? words.t("agentFiguresDenied") : null;

const isUsed = ({ kind, here }: AgentDoc): boolean =>
  kind === "hook" || (kind === "skill" && here !== "other-computer");

const seesWith = ({ read: { doc }, rights: { unasked } }: Now): Used | null => {
  if (unasked.review && (isReviewed(doc) || doc.places.some(touched))) return "reviews.read";
  return unasked.settle && isSettledApart(doc) ? "agents.resolve" : null;
};

/** What the card would show too with a permission the person did not give. */
export function allowing({ act }: With) {
  let needs: Used | null = null;
  const see = button("action", () => needs && act.allow(needs));
  const copies = button("action", () => act.allow("history.read"));
  const hooks = button("action", () => act.allow("agents.hooks"));
  const figures = button("action", () => act.allow("activity.read"));
  const buttons = made("div", { className: "actions" });
  const without = made("p", { className: "about" });
  const one = made("div");
  return (now: Now): HTMLElement | null => {
    const { read, rights, busy, words } = now;
    needs = seesWith(now);
    const lacksCopies = !rights.copies && hasCopies(now);
    const all = [
      rights.unasked.hooks && read.doc.kind === "hook"
        ? hooks.draw({ label: words.t("agentAllowHooks"), disabled: busy })
        : null,
      rights.unasked.figures && isUsed(read.doc)
        ? figures.draw({ label: words.t("agentAllowFigures"), disabled: busy })
        : null,
      needs ? see.draw({ label: words.t("agentAllowSee"), disabled: busy }) : null,
      lacksCopies && rights.unasked.copies
        ? copies.draw({ label: words.t("agentAllowCopies"), disabled: busy })
        : null,
    ];
    const isOffered = all.some((each) => each);
    const isDenied = lacksCopies && !rights.unasked.copies;
    say(without, isDenied ? words.t("agentCopiesDenied") : "");
    place(buttons, all);
    place(one, [isDenied ? without : null, isOffered ? buttons : null]);
    return isOffered || isDenied ? one : null;
  };
}
