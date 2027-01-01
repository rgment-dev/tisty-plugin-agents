import type { AgentHand, ReviewCard, ReviewLeaning, ReviewSign } from "tisty-api";
import type { Differing } from "../core/card.ts";
import { isRetargeted, retimedBy } from "../core/proposed.ts";
import { stamped } from "../words/format.ts";
import type { Speech, Word } from "../words/index.ts";
import type { Now, With } from "./actions.ts";
import { shutSaid, unagreedSaid } from "./allowing.ts";
import { type Aside, type Change, notice } from "./notice.ts";
import { differsSaid } from "./saying/differs.ts";

const SIGN: Record<ReviewSign, Word> = {
  secret: "hookSafeSecret",
  fetched: "hookSafeFetched",
  network: "hookSafeNetwork",
  credentials: "hookSafeCreds",
};
const QUIET: readonly ReviewSign[] = ["network", "credentials"];

const HAND: Record<AgentHand, Word> = {
  here: "agentHandHere",
  elsewhere: "agentHandElsewhere",
  agent: "agentHandAgent",
  earlier: "agentHandEarlier",
  outside: "agentHandOutside",
};

const sidesOf = (found: Differing | undefined, inTisty: string, inFile: string): Change["sides"] =>
  found && found.lines.length > 0 ? { lines: found.lines, inTisty, inFile } : null;

const alone = (
  change: Omit<Change, "key" | "files" | "reaches" | "discard"> & Partial<Change>,
): Change => ({
  key: "",
  files: [],
  reaches: [],
  discard: null,
  ...change,
});

/** What the lines do not tell, or why they are not there. */
const linesSaid = (found: Differing | undefined, { unseen, words }: Now): string[] =>
  found ? differsSaid(found, words) : unseen ? [unseen] : [];

function asidesOf(one: ReviewCard, { fields }: Now["read"], { t }: Speech): Aside[] {
  const retimed = retimedBy(one, fields);
  const signs = one.signs ?? [];
  return [
    ...(retimed ? [{ title: t("agentProposalRetimed"), ...retimed }] : []),
    ...(signs.length > 0
      ? [
          {
            title: t("agentProposalSignals"),
            lines: signs.map((sign) => ({ words: t(SIGN[sign]), isQuiet: QUIET.includes(sign) })),
          },
        ]
      : []),
  ];
}

/** What an assistant proposes. It is only told here: what settles it is asked in a window of Tisty's own. */
export function proposal({ act }: With) {
  const drawn = notice();
  return (one: ReviewCard, now: Now): HTMLElement => {
    const { read, rights, busy, words } = now;
    const { t, fill } = words;
    const { name } = one.by;
    const isHook = read.doc.kind === "hook";
    const isElsewhere = isRetargeted(one, read.fields);
    const watched = name ? fill("agentProposalHookWatch", name) : t("agentProposalHookWatchSomeone");
    const choice = (leaning: ReviewLeaning, label: Word) => ({
      label: t(label),
      disabled: busy,
      press: () => void act.settleProposed(leaning),
    });
    return drawn({
      title: name ? fill("agentProposalBy", name) : t("agentProposalSomeone"),
      at: stamped(words, one.at),
      warnings: shutSaid(now),
      lead: "",
      changes: [
        alone({
          warnings: [
            ...(isHook ? [watched] : []),
            ...(isElsewhere ? [t("agentProposalRetargeted")] : one.notes),
            ...linesSaid(read.proposedWords, now),
          ],
          lead: t(isHook ? "agentProposalHookLead" : "agentProposalLead"),
          asides: isHook ? asidesOf(one, read, words) : [],
          sides: sidesOf(read.proposedWords, t("agentProposalApproved"), t("agentProposalProposed")),
          approve: rights.decide && !isElsewhere ? choice("take", "agentApproveChange") : null,
          discard: rights.decide ? choice("leave", "agentDiscardChange") : null,
        }),
      ],
    });
  };
}

/** Words the person has not approved, beside the last ones they did. */
export function unagreed({ act }: With) {
  const drawn = notice();
  return (now: Now): HTMLElement => {
    const { read, rights, busy, words } = now;
    const { agreeing } = read.doc;
    const { t } = words;
    const without =
      agreeing && agreeing.approved !== "kept"
        ? [t(agreeing.approved === "never" ? "agentAgreeNever" : "agentAgreeElsewhere")]
        : linesSaid(read.unagreedWords, now);
    return drawn({
      title: t("agentHereNotAgreed"),
      at: null,
      warnings: unagreedSaid(now),
      lead: "",
      changes: [
        alone({
          warnings: without,
          lead: agreeing ? t(HAND[agreeing.hand]) : "",
          asides: [],
          sides: sidesOf(read.unagreedWords, t("agentProposalApproved"), t("agentAgreeNow")),
          approve:
            rights.choose && read.unagreed
              ? { label: t("agentAgree"), disabled: busy, press: () => void act.agree() }
              : null,
        }),
      ],
    });
  };
}
