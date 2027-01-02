import type {
  AgentWhom,
  ReviewLeaning,
  Thing,
} from "tisty-api";
import type { Asked } from "../core/asking.ts";
import type { CardRead, Compared, Plan, Rights } from "../core/card.ts";
import type { EntryTurn, HookEntry } from "../core/hook-entries.ts";
import type { Period } from "../core/hook-figures.ts";
import type { Tried } from "../core/hook-sample.ts";
import type { SkillHeader } from "../core/skill-head.ts";
import type { Trigger } from "../core/trigger.ts";
import type { Used } from "../core/used.ts";
import type { Speech, Word } from "../words/index.ts";
import type { Folding } from "./folding.ts";

/**
 * What a person can do on the card of one document. What asks them says whether it was done; what reads gives null once it
 * has told them why it could not.
 */
export interface Actions {
  retry(): void;
  /** Asks the person for what the card needs to show more. */
  allow(what: Used): void;
  addLead(file: string): Promise<boolean>;
  /** Opens the window of Tisty where the person decides on a file that waits, for what the file says or for what Tisty has. */
  bringIn(path: string): Promise<boolean>;
  overwrite(path: string): Promise<boolean>;
  putBack(copy: Thing): Promise<boolean>;
  copyRule(to: string): Promise<boolean>;
  moveSkill(to: AgentWhom): Promise<boolean>;
  applyHere(): Promise<boolean>;
  takeOutHere(): Promise<boolean>;
  /** Opens the window of Tisty where the person settles what an assistant proposes: nothing here says what they chose. */
  settleProposed(leaning: ReviewLeaning): Promise<boolean>;
  /** The same of what the document says now, for it to reach its files. */
  agree(): Promise<boolean>;
  /** Has the document say it is for the computer its folder is of. */
  goByFolder(): Promise<boolean>;
  keepTheirs(path: string): Promise<boolean>;
  writeTisty(path: string): Promise<boolean>;
  setHeader(header: SkillHeader): Promise<boolean>;
  setTrigger(trigger: Trigger): Promise<boolean>;
  /** Looks at the files again and writes what is missing; the first time, Tisty asks before it does. */
  setSync(on: boolean, agent?: string): Promise<boolean>;
  edit(on: boolean): void;
  openHistory(): void;
  openSettings(): void;
  copyLink(): void;
  /** Has the person approve the script and the line that runs it in the files of its assistants, or mends what is there. */
  registerHook(script: string): Promise<boolean>;
  takeOutHook(script: string): Promise<boolean>;
  /** Counts its calls from then on in the card, or tells why it could not. */
  countFrom(period: Period): void;
  /** Counts them from now on, or all of them again. */
  markCalls(on: boolean): Promise<boolean>;
  setEntry(one: HookEntry, what: EntryTurn): Promise<boolean>;
  /** Runs it once in the place of that script, and tells how it ended. */
  tryHook(ended: (tried: Tried) => void, script: string): void;
  copyOf(copy: Thing): Promise<string | null>;
  /** Thinks of giving the skill to someone else, or null once they no longer do. */
  choose(to: AgentWhom | null): void;
  copyText(text: string): Promise<boolean>;
  copyPath(path: string): void;
  openMenu(path: string, x: number, y: number): void;
}

export interface With {
  readonly act: Actions;
  readonly fold: Folding;
  /** Draws the card again, after something only its parts know has changed. */
  redraw(): void;
}

export interface Now {
  readonly read: CardRead;
  readonly rights: Rights;
  /** A part of the card that could not be read, and why, or null. */
  readonly partUnread: { readonly what: Word; readonly why: string } | null;
  readonly busy: boolean;
  /** Whether the person is writing in the document. */
  readonly editing: boolean;
  /** Why the words that wait for the person could not be read, or null. */
  readonly unseen: string | null;
  /** How each file that moved outside differs, by its path, once it is compared. */
  compared(path: string): Asked<Compared> | null;
  readonly plan: Asked<Plan> | null;
  readonly words: Speech;
}

const isTheirs = ({ doc: { kind }, here }: CardRead): boolean =>
  kind !== "memory" && here !== "other-computer";

/** Whether the person writes in the document here: neither its assistant alone nor another computer does. */
export const mayWrite = ({ read, rights }: Now): boolean => !rights.isLocked && isTheirs(read);

/** Whether the card changes what heads it. */
export const mayEdit = ({ read, rights }: Now): boolean => rights.organize && isTheirs(read);
