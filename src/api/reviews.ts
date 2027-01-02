import type { Answer, ReviewCard, ReviewLeaning, Thing } from "tisty-api";
import type { Differing } from "../core/card.ts";
import type { Waits } from "../core/mirrors.ts";
import { leaningFor, type Side } from "../core/settling.ts";
import { linesOf } from "../core/compared.ts";
import { call } from "../../sdk/bridge.ts";
import { pages } from "./docs.ts";

const isOfAnAgent = ({ by }: ReviewCard): boolean => by.kind === "agent";

/** What an assistant proposes over a document, among all that waits for the person there. */
export async function proposedTo(doc: string): Promise<ReviewCard | undefined> {
  // Asked with nothing else, Tisty has it read before the card opens.
  const { items: all } = await call("reviews.list", { of: { doc } });
  if (!all.some((one) => one.kind === "change" && isOfAnAgent(one))) return undefined;
  const { items } = await call("reviews.list", { of: { doc }, kinds: ["change"], fields: true });
  return items.find(isOfAnAgent);
}

/** All the assistants propose, to change and to make. */
export const proposalsHeld = async (): Promise<readonly ReviewCard[]> =>
  (await pages((after) => call("reviews.list", { kinds: ["change", "new"], fields: true, ...after })))
    .flatMap((one) => one.items)
    .filter(isOfAnAgent);

/** How one thing differs from another. */
export async function differenceOf(was: Thing, now: Thing): Promise<Differing> {
  const all = await pages((after) => call("history.compare", { was, now, ...after }));
  return {
    lines: linesOf(all.flatMap(({ items }) => items)),
    cut: all.some(({ cut }) => cut) || all.at(-1)?.next != null,
    endings: all.some(({ endings }) => endings),
    veiled: all.reduce((sum, { veiled }) => sum + veiled, 0),
  };
}

// What they chose in the window is never told: only that it opened.
const opened = (answer: string): Answer => (answer === "declined" ? answer : "done");

/** Opens the window where the person decides on what is proposed. The document they had made is told, or null. */
export async function openProposed(
  { review, print }: ReviewCard,
  suggest: ReviewLeaning,
): Promise<{ readonly answer: Answer; readonly id: string | null }> {
  const { answer, things } = await call("reviews.open", { review, print, suggest });
  return { answer: opened(answer), id: things.find((one) => one.doc !== undefined)?.doc ?? null };
}

/** The same of a file the mirrors left waiting. */
export async function openWaiting(waits: Waits, side?: Side): Promise<{ readonly answer: Answer }> {
  const suggest = side && leaningFor(side, waits);
  const { answer } = await call("reviews.open", { review: waits.review, ...(suggest && { suggest }) });
  return { answer: opened(answer) };
}
