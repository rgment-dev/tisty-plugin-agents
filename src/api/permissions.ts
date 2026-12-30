import { call, hello, Refused } from "../../sdk/bridge.ts";
import { isUnseen } from "../core/unasked.ts";
import { USED, USED_BY, type Used } from "../core/used.ts";

/** It was not done and there is nothing to tell: the person was asked and said no, or said yes and has to press it again. */
export class NotGiven extends Error {}

/** A command the person did not give what it needs has nothing to do, and has not failed. */
export const unlessNot = async (doing: Promise<unknown>): Promise<void> => {
  try {
    await doing;
  } catch (why) {
    if (!(why instanceof NotGiven)) throw why;
  }
};

export interface Allowed {
  /** Ends once it is known what the person gave. */
  readonly ready: Promise<void>;
  /** Ends once it is known what they were never asked for. */
  readonly looked: Promise<void>;
  has(permission: string): boolean;
  /** Whether it is off only because nobody asked the person yet. */
  asks(permission: string): boolean;
  /** Whether it is offered: it is given, or the person is asked for it as they use it. */
  may(permission: string): boolean;
  /**
   * Does it, once the person gives what it needs. Their yes counts as the click Tisty wants right before another question.
   * What copies, opens or stops wants a click of its own, so it waits for them to press it again.
   */
  using<T>(needs: Used, doing: () => Promise<T>): Promise<T>;
}

const lacksClick = (why: unknown): boolean =>
  why instanceof Refused &&
  why.data !== undefined &&
  "lacks" in why.data &&
  why.data.lacks?.permission === "gesture";

const isUnasked = async (one: Used): Promise<boolean> => {
  const { lacks } = await call("permissions.check", { method: USED_BY[one] });
  return lacks?.by === "person" && lacks.permission === one && lacks.ask === "now";
};

export function allowed(changed: () => void): Allowed {
  const given = new Set<string>();
  const waiting = new Set<string>();
  const ready = hello.then(({ permissions }) => {
    for (const one of permissions) given.add(one);
  });
  const look = async () => {
    await ready;
    const off = USED.filter((one) => !given.has(one));
    const unasked = await Promise.all(off.map((one) => isUnasked(one).catch(() => false)));
    for (const [at, one] of off.entries()) if (unasked[at]) waiting.add(one);
    if (waiting.size > 0) changed();
  };
  const looked = look();
  return {
    ready,
    looked,
    has: (one) => given.has(one),
    asks: (one) => waiting.has(one),
    may: (one) => given.has(one) || waiting.has(one),
    async using(needs, doing) {
      if (given.has(needs)) return doing();
      await looked;
      if (!waiting.has(needs)) return doing();
      const since = performance.now();
      const { lacks } = await call("permissions.ask", { method: USED_BY[needs] });
      if (lacks?.permission === needs && lacks.ask === "now") {
        // Tisty brings up only so many questions. The call goes on without one, and its refusal says why.
        if (isUnseen(since)) return doing();
        // They went on to Settings, where it is given a while later.
        throw new NotGiven();
      }
      waiting.delete(needs);
      if (lacks?.permission !== needs) given.add(needs);
      changed();
      if (!given.has(needs)) throw new NotGiven();
      try {
        return await doing();
      } catch (why) {
        throw lacksClick(why) ? new NotGiven() : why;
      }
    },
  };
}
