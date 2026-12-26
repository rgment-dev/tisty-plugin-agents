import type { AgentWhom, HookListed } from "tisty-api";
import type { Asked } from "../../core/asking.ts";
import type { Plan } from "../../core/card.ts";
import type { Draft, Pressed } from "../../core/coming.ts";
import type { FolderRead } from "../../core/folder.ts";
import type { Trigger } from "../../core/trigger.ts";
import type { Speech } from "../../words/index.ts";

export type FoundHook = Extract<HookListed, { kind: "found" }>;

export interface NewSkill {
  readonly name: string;
  readonly about: string;
  readonly to: AgentWhom;
}

export interface NewHook extends Trigger {
  readonly name: string;
  readonly everyone: boolean;
}

/** What is asked in a window of the page, before Tisty asks for the yes. */
export type Asks = "skill" | "skill-here" | "hook" | "found";

/** What the person can do in the page of the folder. What asks them says whether it was done. */
export interface FolderActions {
  retry(): void;
  ask(what: Asks | null): void;
  openDoc(id: string): void;
  openImport(): void;
  makeSkill(asked: NewSkill, everyone: boolean): Promise<boolean>;
  makeHook(asked: NewHook): Promise<boolean>;
  bringHook(key: string): Promise<boolean>;
  /** Looks at the files again and writes what is missing; the first time, Tisty asks before it does. */
  runSync(): void;
  setSync(on: boolean, agent?: string): void;
  giveAll(id: string): void;
  /** Opens the window of Tisty where the person settles it: nothing here says what they chose. */
  resolveDraft(draft: Draft, pressed: Pressed): void;
  /** Thinks of whom the skill to make is for. */
  choose(name: string, to: AgentWhom): void;
}

export interface FolderRights {
  readonly write: boolean;
  readonly hooks: boolean;
  readonly open: boolean;
  readonly bring: boolean;
}

export interface FolderNow {
  readonly read: FolderRead;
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
