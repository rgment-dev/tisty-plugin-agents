import type { Answer } from "tisty-api";

/** Nobody reads a question and answers it this fast. */
const UNSEEN_MS = 400;

/** The no came from Tisty by itself: it no longer asks what the person already turned down. */
export class Unasked extends Error {}

export async function heard<T extends { readonly answer: Answer }>(question: Promise<T>): Promise<T> {
  const since = performance.now();
  const told = await question;
  if (told.answer === "declined" && performance.now() - since < UNSEEN_MS) throw new Unasked();
  return told;
}
