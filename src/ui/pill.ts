import type { AgentPlaceState } from "tisty-api";
import { made } from "../../sdk/draw.ts";
import type { Speech, Word } from "../words/index.ts";
import { glyph, type Icon } from "./icons.ts";
import { readOnly } from "./parts.ts";

const ASSISTANT: Readonly<Record<string, PillTone>> = {
  global: "blue",
  claude: "orange",
  codex: "teal",
  copilot: "indigo",
  gemini: "green",
  cursor: "brown",
  dsh: "gray",
};

export type PillTone =
  | "green"
  | "amber"
  | "red"
  | "purple"
  | "blue"
  | "orange"
  | "teal"
  | "indigo"
  | "brown"
  | "gray"
  | "quiet";

/** The hue Tisty gives an assistant in the sidebar too. */
export const toneOf = (level: string): PillTone => ASSISTANT[level] ?? "quiet";

export interface Pill {
  readonly words: string;
  readonly tone: PillTone;
  readonly icon?: Icon;
}

const STATE: Record<AgentPlaceState["kind"], readonly [Word, PillTone, Icon]> = {
  synced: ["agentSynced", "green", "done"],
  pending: ["agentPending", "quiet", "refresh"],
  held: ["agentHeldPill", "amber", "pause"],
  unled: ["agentPaused", "amber", "pause"],
  unproven: ["agentUnproven", "amber", "alert"],
  outside: ["agentOutside", "amber", "alert"],
  both: ["agentBoth", "red", "alert"],
  off: ["agentPaused", "quiet", "pause"],
  "no-consent": ["agentNotAllowed", "quiet", "lock"],
  empty: ["agentNothing", "quiet", "alert"],
  linked: ["agentLinkedFile", "red", "alert"],
  broken: ["agentBroken", "red", "alert"],
  fronted: ["agentFronted", "quiet", "alert"],
  unreadable: ["agentUnreadable", "red", "alert"],
};

export function stateOf(kind: AgentPlaceState["kind"], { t }: Speech): Pill {
  const [word, tone, icon] = STATE[kind];
  return { words: t(word), tone, icon };
}

export function pill() {
  const one = made("span");
  return ({ words, tone, icon }: Pill): HTMLElement => {
    one.className = `pill ${tone}`;
    readOnly(one, [...(icon ? [glyph(icon, 12)] : []), words]);
    return one;
  };
}
