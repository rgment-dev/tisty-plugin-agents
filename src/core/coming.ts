import type { AgentAgainst, AgentLine } from "tisty-api";

export type SignalKind = "secret" | "fetched" | "network" | "credentials" | "third-party";

export interface Signal {
  readonly kind: SignalKind;
  readonly level: "low" | "medium" | "high";
}

/** Words that wait for the person, beside the ones they approved. */
export interface Waiting {
  readonly print: string;
  readonly lines: readonly AgentLine[];
  readonly more: boolean;
  readonly against: AgentAgainst | null;
  readonly signals: readonly Signal[];
}

export interface Changes {
  readonly proposal: Waiting | null;
  readonly unagreed: Waiting | null;
}

/** What only a yes in Tisty's own window settles. */
export type Settled = "proposal" | "unagreed" | "apart";

/** Which button opened that window: it only stands out there, and answers nothing. */
export type Pressed = "approve" | "discard";

/** An assistant that runs hooks. */
export interface HookAgent {
  readonly id: string;
  readonly name: string;
  readonly connected: boolean;
}

/** Something an assistant asks to make. */
export interface Draft {
  readonly id: string;
  readonly print: string;
  readonly kind: "rule" | "skill" | "hook" | "memory";
  readonly name: string;
  readonly at: string;
  readonly via: string | null;
}
