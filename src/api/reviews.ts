import type {
  AgentDraft,
  AgentLeaning,
  AgentProposal,
  AgentWords,
  Answer,
  ReviewCard,
  ReviewLeaning,
} from "tisty-api";
import type { Compared } from "../core/card.ts";
import type { Waits } from "../core/mirrors.ts";
import { leaningFor, type Side } from "../core/settling.ts";
import { linesOf } from "../core/compared.ts";
import { call } from "../../sdk/bridge.ts";
import { pages } from "./docs.ts";

const LEANS: Record<AgentLeaning, ReviewLeaning> = { approve: "take", discard: "leave" };

/** What an assistant proposes over a document, among all that waits for the person there. */
export async function reviewOf(doc: string, { print }: AgentProposal): Promise<ReviewCard | undefined> {
  const { items } = await call("reviews.list", { of: { doc }, kinds: ["change"] });
  return items.find((one) => one.by.kind === "agent" && one.print === print);
}

/** All that waits to be made. */
export const reviewsNew = async (): Promise<readonly ReviewCard[]> =>
  (await pages((after) => call("reviews.list", { kinds: ["new"], ...after }))).flatMap((one) => one.items);

/** What it would change, beside what the document says now. */
export async function wordsOf(doc: string, { review, print }: ReviewCard): Promise<AgentWords> {
  const { items, cut, next } = await call("history.compare", { was: { doc }, now: { review } });
  return { print, lines: linesOf(items), more: cut || next !== null, against: null, signals: [] };
}

interface Decided {
  readonly answer: Answer;
  /** The document they had made, or null. */
  readonly id: string | null;
}

/** Nothing here says what they chose: only that the window opened, or that Tisty no longer opens it. */
async function openReview(found: ReviewCard | undefined, leaning: AgentLeaning): Promise<Decided> {
  if (!found) throw new Error("it no longer waits");
  const { review, print } = found;
  const { answer, things } = await call("reviews.open", { review, print, suggest: LEANS[leaning] });
  return {
    answer: answer === "declined" ? answer : "done",
    id: things.find((one) => one.doc !== undefined)?.doc ?? null,
  };
}

// Tisty takes what asks the person only within a second of their click: it is looked for now only when it was not found before.
export const openProposal = async (
  doc: string,
  proposal: AgentProposal,
  read: ReviewCard | undefined,
  leaning: AgentLeaning,
): Promise<Decided> => openReview(read ?? (await reviewOf(doc, proposal)), leaning);

const isOf =
  ({ print, at }: AgentDraft) =>
  (one: ReviewCard): boolean =>
    one.by.kind === "agent" && one.print === print && one.at === at;

export const openDraft = async (
  draft: AgentDraft,
  read: readonly ReviewCard[],
  leaning: AgentLeaning,
): Promise<Decided> =>
  openReview(read.find(isOf(draft)) ?? (await reviewsNew()).find(isOf(draft)), leaning);

/** How a file the mirrors left waiting differs from what the document says. */
export async function differenceOf(doc: string, { review }: Waits): Promise<Omit<Compared, "unseen">> {
  const all = await pages((after) => call("history.compare", { was: { doc }, now: { review }, ...after }));
  return {
    lines: linesOf(all.flatMap(({ items }) => items)),
    cut: all.some(({ cut }) => cut) || all.at(-1)?.next != null,
    endings: all.some(({ endings }) => endings),
    veiled: all.reduce((sum, { veiled }) => sum + veiled, 0),
  };
}

/** Opens the window where the person decides on a file the mirrors left waiting. What they chose is not told either. */
export async function openWaiting(side: Side, waits: Waits): Promise<{ readonly answer: Answer }> {
  const suggest = leaningFor(side, waits);
  const { answer } = await call("reviews.open", { review: waits.review, ...(suggest && { suggest }) });
  return { answer: answer === "declined" ? answer : "done" };
}
