import type { Answer } from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";

const OPENED_BY = ["mirror.out", "mirror.in", "mirror.obeyed"] as const;

/** Whether the mirrors of the plugin are what keeps the files of the assistants: until Tisty goes over to them there is none. */
export async function hasMirrors(has: (permission: string) => boolean): Promise<boolean> {
  if (!OPENED_BY.some(has)) return false;
  try {
    return (await call("mirror.list", {})).items.length > 0;
  } catch (why) {
    if (why instanceof Refused && why.why === "denied") return false;
    throw why;
  }
}

/** Brings them up to date. What is left for the person to decide is no failure: the page tells it once it is read again. */
export async function runMirrors(): Promise<{ readonly answer: Answer }> {
  const { answer } = await call("mirror.run", {});
  return { answer: answer === "declined" ? answer : "done" };
}
