import type { VersionCard } from "tisty-api";
import type { CardRead } from "../../core/card.ts";
import type { CardFile } from "../../core/card-files.ts";
import { type Carried, levelNamed } from "../../core/carried.ts";
import { addressOf } from "../../core/front.ts";
import type { Here } from "../../core/here.ts";
import { isFronted, isNotAllowed } from "../../core/standing.ts";
import type { Speech, Word } from "../../words/index.ts";
import { weigh } from "../../words/weigh.ts";
import type { Told } from "../parts.ts";

type Sized = Pick<Told, "value" | "tone">;

const CODEX_CAP = 32 * 1024;
const CODEX_NEAR = 28 * 1024;
const ANTIGRAVITY_CAP = 24_000;

export function sizeOf(
  { kind }: Carried,
  { agent, bytes }: CardFile,
  words: Speech,
): Sized | null {
  const { fill } = words;
  if (bytes === null) return null;
  const value = weigh(bytes, words);
  if (kind !== "rule") return { value };
  if (agent === "antigravity" && bytes > ANTIGRAVITY_CAP)
    return { value: fill("agentFileOverAntigravity", value), tone: "red" };
  if (agent !== "codex" || bytes < CODEX_NEAR) return { value };
  return bytes > CODEX_CAP
    ? { value: fill("agentFileOverCap", value), tone: "red" }
    : { value: fill("agentFileNearCap", value), tone: "amber" };
}

const endsOf = (flags: readonly string[], { t }: Speech): string => {
  if (flags.includes("crlf")) return "CRLF";
  return flags.includes("as-is") ? t("agentFileMixedEnds") : "LF";
};

export function formatOf({ isCode }: Carried, body: string, words: Speech): string {
  const [address = "", ...flags] = addressOf(body);
  const ending = address.match(/\.([a-z0-9]+)$/i)?.[1]?.toUpperCase();
  return [
    isCode ? (ending ?? words.t("agentFilePlain")) : "Markdown",
    endsOf(flags, words),
    flags.includes("bom") && "BOM",
    flags.includes("open-end") && words.t("agentFileOpenEnd"),
  ]
    .filter(Boolean)
    .join(" · ");
}

const NOT_HERE: Record<Exclude<Here, "applied">, Word> = {
  waiting: "agentFileSyncsWaiting",
  declined: "agentFileSyncsDeclined",
  "not-agreed": "agentFileSyncsNotAgreed",
  "other-memory": "agentFileSyncsOtherMemory",
  "other-computer": "agentFileSyncsOtherComputer",
  apart: "agentFileSyncsApart",
  contested: "agentFileSyncsContested",
  aside: "agentFileSyncsAside",
  newer: "agentFileSyncsNewer",
};

type Standing = Pick<CardRead, "doc" | "files" | "here" | "isOff">;

function standsOf({ doc, files, here, isOff }: Standing, { t, fill }: Speech): string {
  if (isOff) return t("agentFileSyncsFolderOff");
  if (here !== "applied") return t(NOT_HERE[here]);
  if (doc.kind === "memory") return t("agentFileSyncsReads");
  if (files.length === 0) return t("agentFileSyncsNowhere");
  if (files.every(isNotAllowed)) return t("agentFileSyncsNotAllowed");
  const stopped = files.filter((one) => one.state === "paused" || isNotAllowed(one));
  if (stopped.length === files.length) return t("agentFileSyncsPaused");
  if (stopped.length > 0) return fill("agentFileSyncsBut", stopped.map((one) => one.name).join(", "));
  return t("agentFileSyncsYes");
}

export const syncsOf = (read: Standing & Pick<CardRead, "proposed">, words: Speech): string =>
  read.proposed ? words.fill("agentFileSyncsProposal", standsOf(read, words)) : standsOf(read, words);

const WHOLE = { none: "agentFileNone", many: "agentBackups", shut: "agentBackupsShut", unread: "agentBackupsUnread" } as const;
const AMONG = { none: "agentNoCopies", many: "agentCopies", shut: "agentCopiesShut", unread: "agentCopiesUnread" } as const;

/** How many copies are kept of a file, beside a label that says so or, with none, among other facts of the file. */
export function copiesSaid(
  copies: readonly VersionCard[] | null,
  isAllowed: boolean,
  isLabelled: boolean,
  { t, fill, perCount }: Speech,
): string {
  const said = isLabelled ? WHOLE : AMONG;
  if (!copies) return t(isAllowed ? said.unread : said.shut);
  if (copies.length === 0) return t(said.none);
  const many = perCount(said.many, copies.length);
  return copies.some(({ first }) => first) ? fill("agentCopiesWithOriginal", many) : many;
}

export function noteOf(doc: Carried, file: CardFile, { t }: Speech): string | null {
  if (isFronted(file, doc)) return t("agentFronted");
  return doc.level === "global" && doc.kind === "rule" && file.agent === "copilot" ? t("agentCopilotFiles") : null;
}

export function forWhom(doc: Carried, { t, fill }: Speech): string {
  const { level } = doc;
  if (level === "global") return t("agentForAll");
  if (level === "shared") return t("agentForShared");
  return fill("agentForOnly", levelNamed(doc) ?? level);
}
