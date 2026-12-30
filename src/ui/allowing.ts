import type { AgentDoc } from "tisty-api";
import { made, place } from "../../sdk/draw.ts";
import { touched } from "../core/places.ts";
import type { Now, With } from "./actions.ts";
import { button } from "./parts.ts";

const hasMoreToSee = ({ places, proposal, here }: AgentDoc): boolean =>
  proposal !== null ||
  here === "not-agreed" ||
  here === "apart" ||
  places.some((one) => touched(one) || one.copies.length > 0);

/** Why what waits cannot be chosen here, unless the person is still to be asked for it. */
export const shutSaid = ({ rights, words }: Now): string[] =>
  rights.choose || rights.unasked.see
    ? []
    : [words.t(rights.see ? "agentChoiceShut" : "agentChoiceDenied")];

/** What the card would show too with a permission the person was never asked for. */
export function allowing({ act }: With) {
  const see = button("action", () => act.allow("agents.resolve"));
  const hooks = button("action", () => act.allow("agents.hooks"));
  const one = made("div", { className: "actions" });
  return ({ read, rights, busy, words }: Now): HTMLElement | null => {
    const { doc } = read;
    const all = [
      rights.unasked.hooks && doc.kind === "hook"
        ? hooks.draw({ label: words.t("agentAllowHooks"), disabled: busy })
        : null,
      rights.unasked.see && hasMoreToSee(doc)
        ? see.draw({ label: words.t("agentAllowSee"), disabled: busy })
        : null,
    ];
    place(one, all);
    return all.some((each) => each) ? one : null;
  };
}
