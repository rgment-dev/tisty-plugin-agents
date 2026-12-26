import type { AgentDoc, AgentHand, AgentPlace, AgentWrote } from "tisty-api";
import { each, made, place, say } from "../../sdk/draw.ts";
import { type Barred, choicesOf, type Version, versionsOf } from "../core/outside.ts";
import { reachOf, wroteOf } from "../core/places.ts";
import { stamped } from "../words/format.ts";
import type { Counted, Speech, Word } from "../words/index.ts";
import type { Now, With } from "./actions.ts";
import { glyph } from "./icons.ts";
import { compared as comparing } from "./lines.ts";
import { button, line, readOnly } from "./parts.ts";
import { fileSaid } from "./saying/places.ts";

const HAND: Record<Exclude<AgentHand, "agent">, Word> = {
  here: "agentSideHere",
  elsewhere: "agentSideElsewhere",
  earlier: "agentSideEarlier",
  outside: "agentSideUnknown",
};

const BARRED: Record<Exclude<Barred, "secret">, Word> = {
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
  const { lines = [], isWhole = false } = one.found ?? {};
  return [
    ...(approves ? [t(isBoth ? "agentApproveBoth" : "agentApproveOutside")] : []),
    ...(discards ? [perCount(discarded, one.places.length)] : []),
    ...(rights.choose && doc.kind === "memory" ? [t("agentMemoryStays")] : []),
    ...(lines.length > 0 ? [t(isWhole ? "agentLinesNow" : "agentLinesChange")] : []),
  ].join(" ");
}

function warningsOf({ barred, found, places }: Version, { read, rights, words }: Now): string[] {
  const { t } = words;
  const { wrote } = read.doc;
  const isSame = found && !found.isWhole && !found.cut && found.lines.length > 0;
  return [
    ...(rights.choose && barred && barred !== "secret" ? [t(BARRED[barred])] : []),
    ...(places[0].state.kind === "both" && wrote ? [inTisty(wrote, words)] : []),
    ...(found?.unseen ? [found.unseen] : []),
    ...(found?.cut ? [t("agentDiffCut")] : []),
    ...(isSame && found.lines.every(({ side }) => side === "same") ? [t("agentOnlyEndings")] : []),
  ];
}

function reachSaid({ places }: Version, doc: AgentDoc, { fill }: Speech): string[] {
  const { also, waits } = reachOf(doc, places);
  return [
    ...(also ? [fill("agentApproveAlso", also)] : []),
    ...(waits ? [fill("agentApproveWaits", waits)] : []),
  ];
}

const pathsOf = ({ places }: Version): readonly [string, ...string[]] => {
  const [first, ...rest] = places.map(({ path }) => path);
  return [first, ...rest];
};

/** The files that changed alike: what changed in them, and the two buttons that decide for all of them. */
function versionDrawn({ act }: With) {
  let paths: readonly [string, ...string[]] = [""];
  const approve = button("action", () => void act.bringIn(paths[0]), "done");
  const discard = button("action", () => void act.overwrite(paths), "close");
  const where = made("div", { className: "where" });
  const warned = made("div", { className: "amber" });
  const lead = made("p");
  const lines = comparing();
  const reach = made("div");
  const buttons = made("div", { className: "actions" });
  const one = made("div", { className: "version" });
  return (now: Version, card: Now, isNamed: boolean, isLed: boolean): HTMLElement => {
    const { read, rights, busy, words } = card;
    const { t } = words;
    paths = pathsOf(now);
    const { found } = now;
    const { approves, discards } = choicesOf(now, read.doc, rights);
    const warnings = warningsOf(now, card);
    const reached = approves ? reachSaid(now, read.doc, words) : [];
    const disabled = busy || !found;
    readOnly(
      where,
      paths.map((path) => made("p", {}, made("code", {}, fileSaid(path)))),
    );
    readOnly(
      warned,
      warnings.map((said) => line(said)),
    );
    say(lead, leadOf(now, card));
    readOnly(
      reach,
      reached.map((said) => line(said)),
    );
    place(buttons, [
      approves ? approve.draw({ label: t("agentApproveChange"), disabled }) : null,
      discards ? discard.draw({ label: t("agentDiscardChange"), disabled }) : null,
    ]);
    place(one, [
      isNamed ? where : null,
      warnings.length > 0 ? warned : null,
      isLed && lead.textContent ? lead : null,
      found && found.lines.length > 0
        ? lines(found.lines, found.isWhole ? null : t("agentsInTisty"), t("agentsInFile"))
        : null,
      reached.length > 0 ? reach : null,
      approves || discards ? buttons : null,
    ]);
    return one;
  };
}

/** The files that changed outside Tisty, in one box, as Tisty tells the change an assistant proposes. */
export function outside(tools: With) {
  const said = made("span");
  const at = made("time");
  const title = made("p", { className: "about" }, glyph("pencil", 14), said, at);
  const shut = made("p", { className: "amber" });
  const lead = made("p");
  const versions = each(
    ({ places }: Version) => places[0].path,
    () => versionDrawn(tools),
  );
  const one = made("section", { className: "notice" });
  return (changed: readonly AgentPlace[], now: Now): HTMLElement => {
    const { read, rights, compared, words } = now;
    const all = versionsOf(read.doc, changed, (path) => compared(path)?.answer ?? null);
    const leads = new Set(all.map((each) => leadOf(each, now)));
    const isShared = all.length > 1 && leads.size === 1;
    const when = wroteOf(changed);
    say(said, titleOf(changed, words));
    say(at, when ? `· ${stamped(words, when)}` : "");
    one.ariaLabel = said.textContent;
    say(shut, words.t(rights.see ? "agentChoiceShut" : "agentChoiceDenied"));
    say(lead, isShared ? [...leads].join("") : "");
    place(one, [
      title,
      rights.choose ? null : shut,
      lead.textContent ? lead : null,
      ...versions(all, now, read.doc.places.length > 1, !isShared),
    ]);
    return one;
  };
}
