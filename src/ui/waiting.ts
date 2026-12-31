import type {
  AgentHand,
  AgentLeaning,
  AgentProposal,
  AgentUnfit,
  AgentWords,
  MeterSignal,
  MeterSignalKind,
} from "tisty-api";
import { isReviewed } from "../core/card.ts";
import { stamped } from "../words/format.ts";
import type { Speech, Word } from "../words/index.ts";
import type { Now, With } from "./actions.ts";
import { shutSaid, undecidedSaid } from "./allowing.ts";
import { type Aside, type Change, notice, type Told } from "./notice.ts";

const SIGNAL: Record<MeterSignalKind, Word> = {
  secret: "hookSafeSecret",
  fetched: "hookSafeFetched",
  network: "hookSafeNetwork",
  credentials: "hookSafeCreds",
  "third-party": "agentHookFoundThirdParty",
};

const UNFIT: Record<AgentUnfit, Word> = {
  retargeted: "agentProposalRetargeted",
  unfit: "agentProposalUnfit",
};

const HAND: Record<AgentHand, Word> = {
  here: "agentHandHere",
  elsewhere: "agentHandElsewhere",
  agent: "agentHandAgent",
  earlier: "agentHandEarlier",
  outside: "agentHandOutside",
};

const linesOf = (
  waiting: AgentWords | null | undefined,
  inTisty: string,
  inFile: string,
): Change["sides"] =>
  waiting && waiting.lines.length > 0 ? { lines: waiting.lines, inTisty, inFile } : null;

const alone = (
  change: Omit<Change, "key" | "files" | "whole" | "reaches" | "discard"> & Partial<Change>,
): Change => ({
  key: "",
  files: [],
  whole: null,
  reaches: [],
  discard: null,
  ...change,
});

/** Why the lines are not there, or that there are more than fit. */
const cutOf = (waiting: AgentWords | null | undefined, { unseen, words }: Now): string[] => [
  ...(unseen ? [unseen] : []),
  ...(waiting?.more ? [words.t("agentDiffCut")] : []),
];

function asidesOf({ retimed }: AgentProposal, signals: readonly MeterSignal[], { t }: Speech): Aside[] {
  return [
    ...(retimed
      ? [{ title: t("agentProposalRetimed"), was: retimed.from, now: retimed.to } as const]
      : []),
    ...(signals.length > 0
      ? [
          {
            title: t("agentProposalSignals"),
            lines: signals.map(({ kind, level }) => ({
              words: t(SIGNAL[kind]),
              isQuiet: level === "medium",
            })),
          },
        ]
      : []),
  ];
}

/** What an assistant proposes. It is only told here: what settles it is asked in a window of Tisty's own. */
export function proposal({ act, fold }: With) {
  const drawn = notice(fold);
  return (one: AgentProposal, now: Now): HTMLElement => {
    const { read, rights, busy, words } = now;
    const { t, fill } = words;
    const waiting = read.changes?.proposal;
    const isOpened = isReviewed(read.doc);
    const maySettle = isOpened ? rights.decide : rights.choose;
    const isHook = one.against !== null;
    const watched = one.via
      ? fill("agentProposalHookWatch", one.via)
      : t("agentProposalHookWatchSomeone");
    const choice = (leaning: AgentLeaning, label: Word) => ({
      label: t(label),
      disabled: busy,
      press: () => void act.resolve("proposal", leaning),
    });
    const told: Told = {
      title: one.via ? fill("agentProposalBy", one.via) : t("agentProposalSomeone"),
      at: stamped(words, one.at),
      warnings: isOpened ? undecidedSaid(now) : shutSaid(now),
      lead: "",
      changes: [
        alone({
          warnings: [
            ...(isHook ? [watched] : []),
            ...(one.stale && !one.unfit ? [t("agentProposalStale")] : []),
            ...(one.unfit ? [t(UNFIT[one.unfit])] : []),
            ...cutOf(waiting, now),
          ],
          lead: t(isHook ? "agentProposalHookLead" : "agentProposalLead"),
          asides: asidesOf(one, waiting?.signals ?? [], words),
          sides: linesOf(
            waiting,
            t(one.against === "registered" ? "agentProposalRegistered" : "agentProposalApproved"),
            t("agentProposalProposed"),
          ),
          approve: maySettle && !one.unfit ? choice("approve", "agentApproveChange") : null,
          discard: maySettle ? choice("discard", "agentDiscardChange") : null,
        }),
      ],
    };
    return drawn(told);
  };
}

/** Words the person has not approved, beside the last ones they did. */
export function unagreed({ act, fold }: With) {
  const drawn = notice(fold);
  return (now: Now): HTMLElement => {
    const { read, rights, busy, words } = now;
    const { agreeing } = read.doc;
    const { t } = words;
    const waiting = read.changes?.unagreed;
    const without =
      agreeing && agreeing.approved !== "kept"
        ? [t(agreeing.approved === "never" ? "agentAgreeNever" : "agentAgreeElsewhere")]
        : [];
    return drawn({
      title: t("agentHereNotAgreed"),
      at: null,
      warnings: shutSaid(now),
      lead: "",
      changes: [
        alone({
          warnings: [...without, ...cutOf(waiting, now)],
          lead: agreeing ? t(HAND[agreeing.hand]) : "",
          asides: [],
          sides: linesOf(waiting, t("agentProposalApproved"), t("agentAgreeNow")),
          approve: rights.choose
            ? {
                label: t("agentAgree"),
                disabled: busy,
                press: () => void act.resolve("unagreed", "approve"),
              }
            : null,
        }),
      ],
    });
  };
}
