import type { AgentLeaning, AgentProposal, Answer, ReviewCard, ReviewLeaning } from "tisty-api";
import { call } from "../../sdk/bridge.ts";

const LEANS: Record<AgentLeaning, ReviewLeaning> = { approve: "take", discard: "leave" };

/** What an assistant proposes over a document, among all that waits for the person there. */
export async function reviewOf(doc: string, { print }: AgentProposal): Promise<ReviewCard | undefined> {
  const { items } = await call("reviews.list", { of: { doc }, kinds: ["change"] });
  return items.find((one) => one.by.kind === "agent" && one.print === print);
}

/** Nothing here says what they chose: only that the window opened, or that Tisty no longer opens it. */
export async function openReview(
  { review, print }: ReviewCard,
  leaning: AgentLeaning,
): Promise<{ readonly answer: Answer }> {
  const { answer } = await call("reviews.open", { review, print, suggest: LEANS[leaning] });
  return { answer: answer === "declined" ? answer : "done" };
}
