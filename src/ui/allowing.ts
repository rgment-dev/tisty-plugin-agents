import { made, place } from "../../sdk/draw.ts";
import { type CardRead, isProposable } from "../core/card.ts";
import { isTouched } from "../core/card-files.ts";
import type { Now, With } from "./actions.ts";
import { button, line, readOnly } from "./parts.ts";

const hasCopies = ({ read }: Now): boolean => [...read.copies.values()].some((one) => one === null);

const shut = (may: boolean, isGiven: boolean, isUnasked: boolean, { t }: Now["words"]): string[] =>
  may || isUnasked ? [] : [t(isGiven ? "agentChoiceShut" : "agentChoiceDenied")];

/** Why what is proposed cannot be settled here: without the permission it is not even told. */
export const shutSaid = ({ rights, words }: Now): string[] =>
  rights.decide ? [] : [words.t("agentChoiceShut")];
/** Why what the document says now cannot be approved here, or not compared. */
export const unagreedSaid = ({ read, rights, words }: Now): string[] => {
  if (!rights.choose) return [words.t(rights.isLocked ? "agentChoiceShut" : "agentChoiceDenied")];
  return rights.files || !read.unagreed ? [] : [words.t("agentCompareDenied")];
};
/** The same of a file that changed outside, unless the person is still to be asked for it. */
export const uncomparedSaid = ({ rights, words }: Now): string[] =>
  rights.see || rights.unasked.see || !rights.choose
    ? shut(rights.choose, rights.see, rights.unasked.see, words)
    : [words.t("agentCompareDenied")];

/** What to allow for the card to tell how much it is used, unless the person is still to be asked for it. */
export const figuresDenied = ({ read, rights, words }: Now): string | null =>
  read.figuresDenied && !rights.unasked.figures ? words.t("agentFiguresDenied") : null;

const isUsed = ({ doc: { kind }, here }: CardRead): boolean =>
  kind === "hook" || (kind === "skill" && here !== "other-computer");

const differs = ({ files }: CardRead): boolean => files.some(isTouched);

/** What its assistants propose, which cannot be known to wait until it may be read. */
const proposedDenied = ({ read, rights, words }: Now): string[] =>
  rights.review || rights.unasked.review || !isProposable(read.doc) || differs(read)
    ? []
    : [words.t("agentProposedDenied")];

/** What to allow for the card to tell where a hook runs, or to put it there. */
const hooksDenied = ({ read, rights, words }: Now): string[] => {
  if (read.doc.kind !== "hook" || rights.unasked.hooks || read.here === "other-computer") return [];
  if (!rights.hooks) return [words.t("agentHooksDenied")];
  if (rights.register) return [];
  return [words.t(rights.mark ? "agentHooksOutDenied" : "agentHooksStoreDenied")];
};

/** What the card would show too with a permission the person did not give. */
export function allowing({ act }: With) {
  const see = button("action", () => act.allow("reviews.read"));
  const copies = button("action", () => act.allow("history.read"));
  const hooks = button("action", () => act.allow("processes.keep"));
  const figures = button("action", () => act.allow("activity.read"));
  const buttons = made("div", { className: "actions" });
  const without = made("div");
  const one = made("div");
  return (now: Now): HTMLElement | null => {
    const { read, rights, busy, words } = now;
    const lacksCopies = !rights.copies && hasCopies(now);
    const all = [
      rights.unasked.hooks && read.doc.kind === "hook"
        ? hooks.draw({ label: words.t("agentAllowHooks"), disabled: busy })
        : null,
      rights.unasked.figures && isUsed(read)
        ? figures.draw({ label: words.t("agentAllowFigures"), disabled: busy })
        : null,
      rights.unasked.review && (isProposable(read.doc) || differs(read))
        ? see.draw({ label: words.t(differs(read) ? "agentAllowSee" : "agentAllowProposed"), disabled: busy })
        : null,
      lacksCopies && rights.unasked.copies
        ? copies.draw({ label: words.t("agentAllowCopies"), disabled: busy })
        : null,
    ];
    const isOffered = all.some((each) => each);
    const denied = [
      ...(lacksCopies && !rights.unasked.copies ? [words.t("agentCopiesDenied")] : []),
      ...proposedDenied(now),
      ...hooksDenied(now),
    ];
    readOnly(
      without,
      denied.map((said) => line(said, "about")),
    );
    place(buttons, all);
    place(one, [denied.length > 0 ? without : null, isOffered ? buttons : null]);
    return isOffered || denied.length > 0 ? one : null;
  };
}
