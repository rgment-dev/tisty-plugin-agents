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

export interface Round {
  readonly answer: Answer;
  /** Whether something was left for the person to decide, which Tisty asks of nobody by itself. */
  readonly leaves?: boolean;
}

export async function runMirrors(): Promise<Round> {
  const { answer } = await call("mirror.run", {});
  return answer === "waiting" ? { answer: "done", leaves: true } : { answer };
}
