import type { AgentDraft, AgentLeaning, AgentWhom, ShortAnswer } from "tisty-api";
import type { Asked } from "../../core/asking.ts";
import type { Plan } from "../../core/card.ts";
import type { Asks, Awaited, FolderRead, FoundHook, NewHook, NewSkill } from "../../core/folder.ts";
import type { Speech } from "../../words/index.ts";

/** What the person can do in the page of the folder. What asks them says whether it was done. */
export interface FolderActions {
  retry(): void;
  ask(what: Asks | null): void;
  openDoc(id: string): void;
  openImport(): void;
  /** Looks for what is new in the files of the assistants; where it may not bring them, it only keeps them up. */
  lookAgain(): void;
  openSettings(): void;
  makeSkill(asked: NewSkill, everyone: boolean): Promise<boolean>;
  makeHook(asked: NewHook): Promise<boolean>;
  bringHook(key: string): Promise<boolean>;
  /** Looks at the files again and writes what is missing; the first time, Tisty asks before it does. */
  runSync(): void;
  setSync(on: boolean, agent?: string): void;
  giveAll(id: string): void;
  resolveShort(ids: readonly string[], answer: ShortAnswer): void;
  /** Opens the window of Tisty where the person settles it: nothing here says what they chose. */
  resolveDraft(draft: AgentDraft, leaning: AgentLeaning): void;
  /** Thinks of whom the skill to make is for. */
  choose(name: string, to: AgentWhom): void;
}

export interface FolderRights {
  /** Whether it may make skills and hooks. */
  readonly add: boolean;
  /** Whether it may open what an assistant asks to make. */
  readonly decide: boolean;
  readonly write: boolean;
  readonly hooks: boolean;
  readonly open: boolean;
  readonly bring: boolean;
}

export interface FolderNow {
  readonly read: FolderRead;
  /** The documents that wait for the person, or null until they are looked at. */
  readonly awaited: Awaited | null;
  readonly rights: FolderRights;
  readonly busy: boolean;
  readonly asks: Asks | null;
  readonly plan: Asked<Plan> | null;
  /** The hooks already in the files of the assistants, or null until they are read. */
  readonly found: readonly FoundHook[] | null;
  /** Why what the assistants ask to make could not be read, or null. */
  readonly draftsUnread: string | null;
  /** Why the last thing was not done, or null. */
  readonly trouble: string | null;
  readonly words: Speech;
}

export interface FolderWith {
  readonly act: FolderActions;
  /** Draws the page again, after something only its parts know has changed. */
  redraw(): void;
}
