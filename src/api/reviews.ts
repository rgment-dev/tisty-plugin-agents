import type {
  AgentLeaning,
  AgentProposal,
  AgentWords,
  Answer,
  ReviewCard,
  ReviewLeaning,
} from "tisty-api";
import type { Waits } from "../core/mirrors.ts";
import { leaningFor, type Side } from "../core/settling.ts";
import { linesOf } from "../core/compared.ts";
import { call } from "../../sdk/bridge.ts";

const LEANS: Record<AgentLeaning, ReviewLeaning> = { approve: "take", discard: "leave" };

/** What an assistant proposes over a document, among all that waits for the person there. */
export async function reviewOf(doc: string, { print }: AgentProposal): Promise<ReviewCard | undefined> {
  const { items } = await call("reviews.list", { of: { doc }, kinds: ["change"] });
  return items.find((one) => one.by.kind === "agent" && one.print === print);
}

/** What it would change, beside what the document says now. */
export async function wordsOf(doc: string, { review, print }: ReviewCard): Promise<AgentWords> {
  const { items, cut, next } = await call("history.compare", { was: { doc }, now: { review } });
  return { print, lines: linesOf(items), more: cut || next !== null, against: null, signals: [] };
}

/** Nothing here says what they chose: only that the window opened, or that Tisty no longer opens it. */
export async function openReview(
  { review, print }: ReviewCard,
  leaning: AgentLeaning,
): Promise<{ readonly answer: Answer }> {
  const { answer } = await call("reviews.open", { review, print, suggest: LEANS[leaning] });
  return { answer: answer === "declined" ? answer : "done" };
}

/** Opens the window where the person decides on a file the mirrors left waiting. What they chose is not told either. */
export async function openWaiting(side: Side, waits: Waits): Promise<{ readonly answer: Answer }> {
  const suggest = leaningFor(side, waits);
  const { answer } = await call("reviews.open", { review: waits.review, ...(suggest && { suggest }) });
  return { answer: answer === "declined" ? answer : "done" };
}
