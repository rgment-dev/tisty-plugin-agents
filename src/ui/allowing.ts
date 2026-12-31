import type { AgentDoc } from "tisty-api";
import { made, place } from "../../sdk/draw.ts";
import { isReviewed } from "../core/card.ts";
import { touched } from "../core/places.ts";
import type { Used } from "../core/used.ts";
import type { Now, With } from "./actions.ts";
import { button } from "./parts.ts";

const hasMoreToSee = (doc: AgentDoc): boolean => {
  const { places, proposal, here } = doc;
  return (
    (proposal !== null && !isReviewed(doc)) ||
    here === "not-agreed" ||
    here === "apart" ||
    places.some((one) => touched(one) || one.copies.length > 0)
  );
};

const shut = (may: boolean, isGiven: boolean, isUnasked: boolean, { t }: Now["words"]): string[] =>
  may || isUnasked ? [] : [t(isGiven ? "agentChoiceShut" : "agentChoiceDenied")];

/** Why what waits cannot be chosen here, unless the person is still to be asked for it. */
export const shutSaid = ({ rights, words }: Now): string[] =>
  shut(rights.choose, rights.see, rights.unasked.see, words);
/** The same of what is proposed to a rule or a skill. */
export const undecidedSaid = ({ rights, words }: Now): string[] =>
  shut(rights.decide, rights.review, rights.unasked.review, words);

const seesWith = ({ read: { doc }, rights: { unasked } }: Now): Used | null => {
  if (unasked.review && isReviewed(doc)) return "reviews.read";
  return unasked.see && hasMoreToSee(doc) ? "agents.resolve" : null;
};

/** What the card would show too with a permission the person was never asked for. */
export function allowing({ act }: With) {
  let needs: Used | null = null;
  const see = button("action", () => needs && act.allow(needs));
  const hooks = button("action", () => act.allow("agents.hooks"));
  const one = made("div", { className: "actions" });
  return (now: Now): HTMLElement | null => {
    const { read, rights, busy, words } = now;
    needs = seesWith(now);
    const all = [
      rights.unasked.hooks && read.doc.kind === "hook"
        ? hooks.draw({ label: words.t("agentAllowHooks"), disabled: busy })
        : null,
      needs ? see.draw({ label: words.t("agentAllowSee"), disabled: busy }) : null,
    ];
    place(one, all);
    return all.some((each) => each) ? one : null;
  };
}
