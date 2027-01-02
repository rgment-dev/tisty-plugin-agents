import type { Answer, Outcome } from "tisty-api";

/** Nobody reads a question and answers it this fast. */
const UNSEEN_MS = 400;
export const isUnseen = (since: number): boolean => performance.now() - since < UNSEEN_MS;

/** The no came from Tisty by itself: it no longer asks what the person already turned down. */
export class Unasked extends Error {}

export async function heard<T extends { readonly answer: Answer | Outcome }>(question: Promise<T>): Promise<T> {
  const since = performance.now();
  const told = await question;
  if (told.answer === "declined" && isUnseen(since)) throw new Unasked();
  return told;
}
