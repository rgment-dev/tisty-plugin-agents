import type { MirrorState } from "tisty-api";
import type { Kind } from "../src/core/carried.ts";
import type { Here } from "../src/core/here.ts";

export interface Copy {
  readonly copy: number;
  readonly bytes: number;
  readonly pinned: boolean;
  readonly savedAt: string | null;
}

/** A file of an assistant the document goes to, as a test has it stand. */
export interface Place {
  /** Where it is as the card says it, in the folder its assistant has by default. */
  readonly path: string;
  readonly state: MirrorState;
  readonly said: string;
  readonly changedAt: string | null;
  readonly copies: readonly Copy[];
  /** Whether it was there before any document of Tisty, and the person has yet to say which stays. */
  readonly isTheirs: boolean;
  /** Whether the person left it to its assistant. */
  readonly isLeft: boolean;
}

export interface RivalShown {
  readonly title: string;
  readonly of: "everyone" | "other";
  /** The computer it is of. */
  readonly name?: string;
}

/** A document of an assistant as a test has it stand, for all that Tisty answers of it to be made from. */
export interface Shown {
  readonly kind: Kind;
  readonly level: string;
  readonly name: string;
  readonly title: string;
  readonly print: string | null;
  readonly here: Here;
  /** Whose it is, by the folder it is in. */
  readonly of: "everyone" | "this";
  /** Whether the person stopped it all. */
  readonly isOff: boolean;
  readonly places: readonly Place[];
  readonly rivals: readonly RivalShown[];
  /** The folders the person gave besides the ones of those files. */
  readonly given: readonly string[];
  /** The ones they have to say again. */
  readonly unset: readonly string[];
  /** Whether Gemini lost the line it reads the file through. */
  readonly isUnled: boolean;
}

export const RULE_PATH = "{home}/.claude/rules/style.md";
export const SKILL_PATH = "{home}/.claude/skills/tidy/SKILL.md";
export const SHARED_PATH = "{home}/.agents/skills/tidy/SKILL.md";
export const ALL_FOLDERS = ["claude", "codex", "agents"];

export const place = (over: Partial<Place> = {}): Place => ({
  path: RULE_PATH,
  state: "in-step",
  said: "",
  changedAt: null,
  copies: [],
  isTheirs: false,
  isLeft: false,
  ...over,
});

export const outside = (over: Partial<Place> = {}) => place({ state: "changed-outside", ...over });

export const doc = (over: Partial<Shown> = {}): Shown => ({
  kind: "rule",
  level: "global",
  name: "style.md",
  title: "Style",
  print: "p1",
  here: "applied",
  of: "everyone",
  isOff: false,
  places: [place()],
  rivals: [],
  given: ["claude"],
  unset: [],
  isUnled: false,
  ...over,
});

export const skillDoc = (over: Partial<Shown> = {}) =>
  doc({
    kind: "skill",
    name: "tidy/SKILL.md",
    title: "Tidy",
    places: [place({ path: SKILL_PATH }), place({ path: SHARED_PATH, state: "to-write" })],
    given: ALL_FOLDERS,
    ...over,
  });

export const hookDoc = (over: Partial<Shown> = {}) =>
  doc({ kind: "hook", name: "guard.sh", title: "Guard", of: "this", places: [], given: ALL_FOLDERS, ...over });
