import type { AgentDoc, DocRead } from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";
import { type CardRead, isProposable } from "../core/card.ts";
import { docPausedIn, type Mirrored, NOT_KEPT, unagreedIn, waitsAt } from "../core/mirrors.ts";
import { byFolder } from "../core/proposed.ts";
import type { Period } from "../core/hook-figures.ts";
import { skillUseOf } from "../core/skill-use.ts";
import { activitiesOf, figuresOf, type Has } from "./activity.ts";
import { copiesOf } from "./copies.ts";
import { agentDoc, agentRows, agentsState, hookOf } from "./agents.ts";
import { foldersHeld, wordsIn } from "./docs.ts";
import { copiesInto } from "./founding.ts";
import { keptByMirrors } from "./mirrors.ts";
import { differenceOf, proposedTo } from "./reviews.ts";

export const setEditing = (on: boolean) => call("card.setEditing", { on });
export const resize = (height: number) => call("card.resize", { height });
export const copyText = (text: string) => call("ui.copy", { text });
export const copyLink = (id: string) => call("ui.copy", { doc: id });
export const copyPath = (path: string) => call("card.copyPath", { kind: "agent-place", path });
export const openMenu = (path: string, x: number, y: number) =>
  call("card.openMenu", { kind: "agent-place", path, x, y });

/** The figures, or only whether the person has to allow them: the rest of the card stands without. */
const counted = async <T>(
  has: Has,
  figures: () => Promise<T>,
): Promise<T | Pick<CardRead, "figuresDenied">> =>
  has("activity.read")
    ? figures().catch((why: unknown) => ({
        figuresDenied: why instanceof Refused && why.why === "denied",
      }))
    : { figuresDenied: true };

const useOf = async (id: string): Promise<Pick<CardRead, "use">> => {
  const activity = (await activitiesOf([id])).get(id);
  return { use: activity && (skillUseOf(activity) ?? undefined) };
};

const hookedOf = async (
  id: string,
  period: Period,
  has: Has,
): Promise<Pick<CardRead, "hook" | "hookAgents" | "figuresDenied">> => {
  const [look, ran, known] = await Promise.all([
    hookOf(id),
    counted(has, async () => ({ figures: await figuresOf(id, period, has) })),
    agentsState().then(
      ({ hookAgents }) => hookAgents,
      () => [],
    ),
  ]);
  if (!("figures" in ran)) return { hook: { look, figures: null }, hookAgents: known, ...ran };
  return { hook: { look, ...ran }, hookAgents: known };
};

const moreOf = async (
  doc: AgentDoc,
  id: string,
  seesHooks: boolean,
  period: Period,
  has: Has,
): Promise<Partial<CardRead>> => {
  if (doc.kind === "skill") return counted(has, () => useOf(id));
  if (doc.kind !== "hook" || !seesHooks) return {};
  return hookedOf(id, period, has).catch((why: unknown) => ({ hookFailed: why }));
};

type Waiting = Pick<
  CardRead,
  "proposed" | "proposedFailed" | "proposedWords" | "unagreed" | "unagreedWords" | "wordsFailed"
>;

const proposedOf = async (doc: AgentDoc, id: string, has: Has): Promise<Waiting> => {
  if (!has("reviews.read") || !isProposable(doc)) return {};
  const proposed = await proposedTo(id).catch((why: unknown) => ({ proposedFailed: why }));
  if (!proposed || "proposedFailed" in proposed) return proposed ?? {};
  return differenceOf({ doc: id }, { review: proposed.review }).then(
    (proposedWords) => ({ proposed, proposedWords }),
    (why: unknown) => ({ proposed, wordsFailed: why }),
  );
};

const unagreedOf = async (doc: AgentDoc, id: string, kept: Mirrored | null, has: Has): Promise<Waiting> => {
  const its = doc.here === "not-agreed" ? unagreedIn(id, kept?.files ?? []) : undefined;
  if (!its) return {};
  const { place, file, waits: unagreed } = its;
  if (!has("mirror.in") || doc.agreeing?.approved !== "kept") return { unagreed };
  return differenceOf({ place, file }, { doc: id }).then(
    (unagreedWords) => ({ unagreed, unagreedWords }),
    (why: unknown) => ({ unagreed, wordsFailed: why }),
  );
};

const byFolderOf = async (
  { here }: AgentDoc,
  reading: Promise<Partial<Pick<DocRead, "fields" | "folder">>>,
): Promise<Pick<CardRead, "byFolder">> => {
  if (here !== "apart") return {};
  const [{ fields, folder = null }, folders] = await Promise.all([reading, foldersHeld().catch(() => [])]);
  return { byFolder: byFolder(fields, folder, folders) };
};

/** What its changes write in other documents, read before the click that asks for them. */
const reachingOf = async (
  { kind, level, copyTo }: AgentDoc,
  reading: Promise<Pick<CardRead, "body">>,
  has: Has,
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
    has,
    period,
  }: {
    readonly seesHooks: boolean;
    readonly has: Has;
    readonly period: Period;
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
  const words: Promise<Pick<CardRead, "body" | "bodyFailed"> & Partial<Pick<DocRead, "fields" | "folder">>> =
    wordsIn(id).catch((why: unknown) => ({ body: null, bodyFailed: why }));
  const [copies, read, more, proposed, unagreed, apart, reaching] = await Promise.all([
    copiesOf(id, doc, kept, has("history.read")),
    words,
    moreOf(doc, id, seesHooks, period, has),
    proposedOf(doc, id, has),
    unagreedOf(doc, id, kept, has),
    byFolderOf(doc, words),
    reachingOf(doc, words, has),
  ]);
  return { doc, kept, copies, waits, ...read, ...more, ...proposed, ...unagreed, ...apart, ...reaching };
}
