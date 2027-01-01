import type { MirrorState } from "tisty-api";
import type { CardFile } from "../core/card-files.ts";
import { choicesOf, type Version, versionsOf } from "../core/outside.ts";
import { reachOf, wroteOf } from "../core/places.ts";
import { stamped } from "../words/format.ts";
import type { Counted, Speech } from "../words/index.ts";
import type { Now, With } from "./actions.ts";
import { uncomparedSaid } from "./allowing.ts";
import { type Change, notice, type Told } from "./notice.ts";
import { differsSaid } from "./saying/differs.ts";
import { fileSaid } from "./saying/places.ts";

const TITLE = {
  outside: "agentOutsideSaid",
  gone: "agentGoneSaid",
  both: "agentBothSaid",
} as const satisfies Record<string, Counted>;

const KIND: Partial<Record<MirrorState, keyof typeof TITLE>> = { "changed-both": "both", missing: "gone" };
const kindOf = ({ state }: CardFile) => KIND[state] ?? "outside";

function titleOf(changed: readonly CardFile[], { perCount }: Speech): string {
  const [first, ...others] = new Set(changed.map(kindOf));
  return perCount(TITLE[others.length > 0 ? "outside" : first], changed.length);
}

/** What each button does, before it is pressed, and what the lines below are. */
function leadOf(one: Version, { read, rights, words }: Now): string {
  const { doc } = read;
  const { approves, discards } = choicesOf(one, doc, rights);
  const { t, perCount } = words;
  const isBoth = one.files[0].state === "changed-both";
  const discarded = one.isGone ? "agentDiscardGone" : "agentDiscardOutside";
  const { lines = [] } = one.found ?? {};
  return [
    ...(approves ? [t(isBoth ? "agentApproveBoth" : "agentApproveOutside")] : []),
    ...(discards ? [perCount(discarded, one.files.length)] : []),
    ...(rights.choose && doc.kind === "memory" ? [t("agentMemoryStays")] : []),
    ...(lines.length > 0 ? [t("agentLinesChange")] : []),
  ].join(" ");
}

function warningsOf({ isGone, found, files }: Version, { read, rights, words }: Now): string[] {
  const { t } = words;
  const { changedAt } = read;
  return [
    ...(rights.choose && isGone ? [t("agentBarredGone")] : []),
    ...(files[0].state === "changed-both" && changedAt ? [words.fill("agentSideTisty", stamped(words, changedAt))] : []),
    ...(found?.unseen ? [found.unseen] : []),
    ...(found ? differsSaid(found, words) : []),
  ];
}

function reachesOf({ files }: Version, all: readonly CardFile[], { fill }: Speech): string[] {
  const { also, waits } = reachOf(all, files);
  return [
    ...(also ? [fill("agentApproveAlso", also)] : []),
    ...(waits ? [fill("agentApproveWaits", waits)] : []),
  ];
}

function sidesOf({ found }: Version, { t }: Speech): Change["sides"] {
  if (!found) return null;
  return found.lines.length > 0
    ? { lines: found.lines, inTisty: t("agentsInTisty"), inFile: t("agentsInFile") }
    : null;
}

/** The files that changed outside Tisty, in one notice: the ones that changed alike are one change in it. */
export function outside({ act }: With) {
  const drawn = notice();

  const changeOf = (one: Version, now: Now, lead: string): Change => {
    const { read, rights, busy, words } = now;
    const { t } = words;
    const { doc } = read;
    const { approves, discards } = choicesOf(one, doc, rights);
    const paths = one.files.map(({ path }) => path);
    const [first] = paths;
    const disabled = busy || (rights.see && !one.found);
    return {
      key: first,
      files: read.files.length > 1 ? paths.map(fileSaid) : [],
      warnings: warningsOf(one, now),
      lead,
      asides: [],
      sides: sidesOf(one, words),
      reaches: approves ? reachesOf(one, read.files, words) : [],
      approve: approves
        ? { label: t("agentApproveChange"), disabled, press: () => void act.bringIn(first) }
        : null,
      discard: discards
        ? { label: t("agentDiscardChange"), disabled, press: () => void act.overwrite(first) }
        : null,
    };
  };

  return (changed: readonly CardFile[], now: Now): HTMLElement => {
    const { compared, words } = now;
    const versions = versionsOf(changed, (path) => compared(path)?.answer ?? null);
    const leads = versions.map((one) => leadOf(one, now));
    const isShared = versions.length > 1 && new Set(leads).size === 1;
    const when = wroteOf(changed);
    const told: Told = {
      title: titleOf(changed, words),
      at: when && stamped(words, when),
      warnings: uncomparedSaid(now),
      lead: isShared ? leads[0] : "",
      changes: versions.map((one, at) => changeOf(one, now, isShared ? "" : leads[at])),
    };
    return drawn(told);
  };
}
