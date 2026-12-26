import type { AgentDoc, AgentHand, AgentPlace, AgentWrote } from "tisty-api";
import { type Barred, choicesOf, type Version, versionsOf } from "../core/outside.ts";
import { reachOf, wroteOf } from "../core/places.ts";
import { stamped } from "../words/format.ts";
import type { Counted, Speech, Word } from "../words/index.ts";
import type { Now, With } from "./actions.ts";
import { type Change, notice, type Told } from "./notice.ts";
import { fileSaid } from "./saying/places.ts";

const HAND: Record<Exclude<AgentHand, "agent">, Word> = {
  here: "agentSideHere",
  elsewhere: "agentSideElsewhere",
  earlier: "agentSideEarlier",
  outside: "agentSideUnknown",
};

const BARRED: Record<Exclude<Barred, "unseen">, Word> = {
  gone: "agentBarredGone",
  unproven: "agentBarredUnproven",
  together: "agentBarredTogether",
  long: "agentBarredLong",
};

const TITLE = {
  outside: "agentOutsideSaid",
  gone: "agentGoneSaid",
  both: "agentBothSaid",
  unproven: "agentUnprovenSaid",
} as const satisfies Record<string, Counted>;

const kindOf = ({ state }: AgentPlace): keyof typeof TITLE => {
  if (state.kind === "both" || state.kind === "unproven") return state.kind;
  return state.kind === "outside" && state.gone ? "gone" : "outside";
};

function titleOf(changed: readonly AgentPlace[], { perCount }: Speech): string {
  const [first, ...others] = new Set(changed.map(kindOf));
  return perCount(TITLE[others.length > 0 ? "outside" : first], changed.length);
}

function inTisty({ hand, via, at }: AgentWrote, words: Speech): string {
  const who =
    hand === "agent"
      ? words.fill("agentSideAgent", via ?? words.t("anAssistant"))
      : words.t(HAND[hand]);
  const said = at ? words.fill("agentSideWhen", who, stamped(words, at)) : who;
  return words.fill("agentSideTisty", said);
}

/** What each button does, before it is pressed, and what the lines below are. */
function leadOf(one: Version, { read, rights, words }: Now): string {
  const { doc } = read;
  const { approves, discards } = choicesOf(one, doc, rights);
  const { t, perCount } = words;
  const isBoth = one.places[0].state.kind === "both";
  const discarded = one.isGone ? "agentDiscardGone" : "agentDiscardOutside";
  const { lines = [], whole = null } = one.found ?? {};
  return [
    ...(approves ? [t(isBoth ? "agentApproveBoth" : "agentApproveOutside")] : []),
    ...(discards ? [perCount(discarded, one.places.length)] : []),
    ...(rights.choose && doc.kind === "memory" ? [t("agentMemoryStays")] : []),
    ...(whole === null ? [] : [t("agentLinesNow")]),
    ...(lines.length > 0 ? [t("agentLinesChange")] : []),
  ].join(" ");
}

function warningsOf({ barred, found, places }: Version, { read, rights, words }: Now): string[] {
  const { t } = words;
  const { wrote } = read.doc;
  const isSame =
    found && !found.cut && found.lines.length > 0 && found.lines.every((one) => one.side === "same");
  return [
    ...(rights.choose && barred && barred !== "unseen" ? [t(BARRED[barred])] : []),
    ...(places[0].state.kind === "both" && wrote ? [inTisty(wrote, words)] : []),
    ...(found?.unseen ? [found.unseen] : []),
    ...(found?.cut ? [t("agentDiffCut")] : []),
    ...(isSame ? [t("agentOnlyEndings")] : []),
  ];
}

function reachesOf({ places }: Version, doc: AgentDoc, { fill }: Speech): string[] {
  const { also, waits } = reachOf(doc, places);
  return [
    ...(also ? [fill("agentApproveAlso", also)] : []),
    ...(waits ? [fill("agentApproveWaits", waits)] : []),
  ];
}

function sidesOf({ found }: Version, { t }: Speech): Change["sides"] {
  if (!found) return null;
  const inFile = t("agentsInFile");
  if (found.whole !== null) return { lines: found.whole, inFile };
  return found.lines.length > 0
    ? { lines: found.lines, inTisty: t("agentsInTisty"), inFile }
    : null;
}

const pathsOf = ({ places }: Version): readonly [string, ...string[]] => {
  const [first, ...rest] = places.map(({ path }) => path);
  return [first, ...rest];
};

const listed = (paths: readonly string[]): string => paths.map(fileSaid).join(", ");

/** The files that changed outside Tisty, in one notice: the ones that changed alike are one change in it. */
export function outside({ act, fold, redraw }: With) {
  const drawn = notice(fold);
  // The files that went back before the person said no to one of the rest, until they decide again.
  let halted: { readonly back: readonly string[]; readonly left: readonly string[] } | null = null;

  const discard = async (paths: readonly [string, ...string[]]) => {
    halted = null;
    const back = await act.overwrite(paths);
    if (back.length === 0 || back.length === paths.length) return;
    halted = { back, left: paths.filter((path) => !back.includes(path)) };
    redraw();
  };
  const approve = (path: string) => {
    halted = null;
    void act.bringIn(path);
  };

  const changeOf = (one: Version, now: Now, lead: string): Change => {
    const { read, rights, busy, words } = now;
    const { t } = words;
    const { doc } = read;
    const { approves, discards } = choicesOf(one, doc, rights);
    const paths = pathsOf(one);
    const disabled = busy || !one.found;
    return {
      key: paths[0],
      files: doc.places.length > 1 ? paths.map(fileSaid) : [],
      warnings: warningsOf(one, now),
      lead,
      asides: [],
      sides: sidesOf(one, words),
      whole: one.found?.cut
        ? {
            see: t("agentSeeWhole"),
            back: t("agentSeeChange"),
            print: JSON.stringify([paths[0], one.places[0].changedAt]),
            inFile: t("agentsInFile"),
            read: () => act.fileOf(paths[0]),
          }
        : null,
      reaches: approves ? reachesOf(one, doc, words) : [],
      approve: approves
        ? { label: t("agentApproveChange"), disabled, press: () => approve(paths[0]) }
        : null,
      discard: discards
        ? { label: t("agentDiscardChange"), disabled, press: () => void discard(paths) }
        : null,
    };
  };

  return (changed: readonly AgentPlace[], now: Now): HTMLElement => {
    const { read, rights, compared, words } = now;
    const versions = versionsOf(read.doc, changed, (path) => compared(path)?.answer ?? null);
    const leads = versions.map((one) => leadOf(one, now));
    const isShared = versions.length > 1 && new Set(leads).size === 1;
    const when = wroteOf(changed);
    const differs = new Set(changed.map(({ path }) => path));
    const back = halted?.back.filter((path) => !differs.has(path)) ?? [];
    const left = halted?.left.filter((path) => differs.has(path)) ?? [];
    const told: Told = {
      title: titleOf(changed, words),
      at: when && stamped(words, when),
      warnings: [
        ...(rights.choose ? [] : [words.t(rights.see ? "agentChoiceShut" : "agentChoiceDenied")]),
        ...(back.length > 0 && left.length > 0
          ? [words.fill("agentDiscardHalted", listed(back), listed(left))]
          : []),
      ],
      lead: isShared ? leads[0] : "",
      changes: versions.map((one, at) => changeOf(one, now, isShared ? "" : leads[at])),
    };
    return drawn(told);
  };
}
