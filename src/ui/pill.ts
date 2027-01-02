import type { MirrorState } from "tisty-api";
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

const NOT_ALLOWED = ["agentNotAllowed", "quiet", "lock"] as const;
const UNWRITTEN = ["agentUnwritten", "red", "alert"] as const;
const WAITS = ["agentHeldPill", "amber", "pause"] as const;
const OUTSIDE = ["agentOutside", "amber", "alert"] as const;

const STATE: Record<MirrorState, readonly [Word, PillTone, Icon]> = {
  "in-step": ["agentSynced", "green", "done"],
  "to-write": ["agentPending", "quiet", "refresh"],
  waiting: WAITS,
  shared: WAITS,
  behind: WAITS,
  "changed-outside": OUTSIDE,
  missing: OUTSIDE,
  "changed-both": ["agentBoth", "red", "alert"],
  paused: ["agentPaused", "quiet", "pause"],
  unapproved: NOT_ALLOWED,
  unplaced: NOT_ALLOWED,
  unknown: NOT_ALLOWED,
  blank: ["agentNothing", "quiet", "alert"],
  cannot: UNWRITTEN,
  "no-place": UNWRITTEN,
};

/** A rule that has a header of its own goes to an assistant only as text. */
export const frontedPill = ({ t }: Speech): Pill => ({ words: t("agentFronted"), tone: "quiet", icon: "alert" });

export function stateOf(state: MirrorState, { t }: Speech): Pill {
  const [word, tone, icon] = STATE[state];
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
