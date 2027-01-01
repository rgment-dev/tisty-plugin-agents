import type { AgentDoc, MeterPeriod } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import { type CardRead, type Hooked, isReviewed } from "../core/card.ts";
import { docPausedIn, NOT_KEPT, waitsAt } from "../core/mirrors.ts";
import { folderOf } from "../core/skill-head.ts";
import { meterFor } from "../core/skill-use.ts";
import { copiesOf } from "./copies.ts";
import { agentDoc, agentRows, agentsState, changesOf, hookOf, meters, metersOf } from "./agents.ts";
import { textOf } from "./docs.ts";
import { copiesInto } from "./founding.ts";
import { keptByMirrors } from "./mirrors.ts";
import { reviewOf, wordsOf } from "./reviews.ts";

export const setEditing = (on: boolean) => call("card.setEditing", { on });
export const resize = (height: number) => call("card.resize", { height });
export const copyText = (text: string) => call("ui.copy", { text });
export const copyLink = (id: string) => call("ui.copy", { doc: id });
export const copyPath = (path: string) => call("card.copyPath", { kind: "agent-place", path });
export const openMenu = (path: string, x: number, y: number) =>
  call("card.openMenu", { kind: "agent-place", path, x, y });

const useOf = async (doc: AgentDoc): Promise<Pick<CardRead, "meter">> => {
  const all = await meters().catch(() => null);
  return { meter: all?.countsSkills ? meterFor(all.skills, folderOf(doc)) : undefined };
};

const hookedOf = async (
  id: string,
  period: MeterPeriod,
): Promise<Pick<CardRead, "hook" | "hookAgents">> => {
  const [look, all, known] = await Promise.all([
    hookOf(id),
    metersOf(period).catch(() => null),
    agentsState().then(
      ({ hookAgents }) => hookAgents,
      () => [],
    ),
  ]);
  const meter = all?.hooks.find((one) => one.doc === id);
  const hook: Hooked = { look, meter, measured: all?.countsSkills ?? false, period };
  return { hook, hookAgents: known };
};

const moreOf = async (
  doc: AgentDoc,
  id: string,
  seesHooks: boolean,
  period: MeterPeriod,
): Promise<Partial<CardRead>> => {
  if (doc.kind === "skill") return useOf(doc);
  if (doc.kind !== "hook" || !seesHooks) return {};
  return hookedOf(id, period).catch((why: unknown) => ({ hookFailed: why }));
};

type Reviewed = Pick<CardRead, "review" | "changesFailed">;

const waitingOf = async (
  doc: AgentDoc,
  id: string,
  sees: boolean,
  reviewed: Promise<Reviewed>,
): Promise<Pick<CardRead, "changes" | "changesFailed">> => {
  if (!doc.proposal && doc.here !== "not-agreed") return {};
  // The words the person has not approved are told by one call alone, with the proposal beside them.
  if (isReviewed(doc) && !(sees && doc.here === "not-agreed")) {
    const { review, changesFailed } = await reviewed;
    if (!review) return changesFailed === undefined ? {} : { changesFailed };
    return wordsOf(id, review).then(
      (proposal) => ({ changes: { proposal, unagreed: null } }),
      (why: unknown) => ({ changesFailed: why }),
    );
  }
  if (!sees) return {};
  return changesOf(id).then(
    (changes) => ({ changes }),
    (why: unknown) => ({ changesFailed: why }),
  );
};

const reviewedOf = async (doc: AgentDoc, id: string, sees: boolean): Promise<Reviewed> => {
  if (!sees || !doc.proposal || !isReviewed(doc)) return {};
  return reviewOf(id, doc.proposal).then(
    (review) => ({ review }),
    (why: unknown) => ({ changesFailed: why }),
  );
};

/** What its changes write in other documents, read before the click that asks for them. */
const reachingOf = async (
  { kind, level, copyTo }: AgentDoc,
  reading: Promise<Pick<CardRead, "body">>,
  has: (permission: string) => boolean,
): Promise<Pick<CardRead, "rows" | "copiesInto">> => {
  const isMoved = kind === "skill" && has("docs.organize");
  const isCopied = kind === "rule" && level === "global" && copyTo.length > 0 && has("docs.add");
  if (!isMoved && !isCopied) return {};
  const rows = await agentRows().catch(() => undefined);
  if (!rows || !isCopied) return { rows };
  const { body } = await reading;
  return { rows, ...(body !== null && { copiesInto: await copiesInto(body, copyTo, rows) }) };
};

/** All the card says of a document, or null for one that carries nothing of an assistant. */
export async function readCard(
  id: string,
  {
    seesHooks,
    seesWaiting,
    seesReviews,
    has,
    period,
  }: {
    readonly seesHooks: boolean;
    readonly seesWaiting: boolean;
    readonly seesReviews: boolean;
    readonly has: (permission: string) => boolean;
    readonly period: MeterPeriod;
  },
): Promise<CardRead | null> {
  const [told, kept] = await Promise.all([agentDoc(id), keptByMirrors(has).catch(() => null)]);
  if (!told) return null;
  const doc = docPausedIn(id, told, kept ?? NOT_KEPT);
  const waits = new Map(
    doc.places.flatMap((at) => {
      const its = waitsAt(at, id, kept?.files ?? []);
      return its ? [[at.path, its] as const] : [];
    }),
  );
  const words = textOf(id).then(
    (body) => ({ body }),
    (why: unknown) => ({ body: null, bodyFailed: why }),
  );
  const reviewed = reviewedOf(doc, id, seesReviews);
  const [copies, read, more, waiting, review, reaching] = await Promise.all([
    copiesOf(id, doc, kept, has("history.read")),
    words,
    moreOf(doc, id, seesHooks, period),
    waitingOf(doc, id, seesWaiting, reviewed),
    reviewed,
    reachingOf(doc, words, has),
  ]);
  return { doc, kept, copies, waits, ...read, ...more, ...waiting, review: review.review, ...reaching };
}
