import type { AgentWhom, ReviewCard, ReviewLeaning } from "tisty-api";
import type { Asked } from "../../core/asking.ts";
import type { Plan } from "../../core/card.ts";
import type { Asks, FolderRead, NewHook, NewSkill } from "../../core/folder.ts";
import type { FoundHook } from "../../core/hook-found.ts";
import type { Offered } from "../../core/spots.ts";
import type { Speech } from "../../words/index.ts";

/** What the person can do in the page of the folder. What asks them says whether it was done. */
export interface FolderActions {
  retry(): void;
  ask(what: Asks | null): void;
  openDoc(id: string): void;
  /** Opens the window to bring files, once the person lets some folder be looked in. */
  openBring(): void;
  /** Has the person let the other folders they gave be looked in. */
  letRead(): void;
  bring(chosen: readonly Offered[]): void;
  /** Looks for what is new in the files of the assistants; where it may not bring them, it only keeps them up. */
  lookAgain(): void;
  openSettings(): void;
  makeSkill(asked: NewSkill, everyone: boolean): Promise<boolean>;
  makeHook(asked: NewHook): Promise<boolean>;
  /** Opens the window of the hooks the person has, once they let the folders of some assistant be looked in. */
  openFound(): void;
  /** Has the person let the folders of the other assistants be looked in for hooks. */
  letHooksBeRead(): void;
  /** Has the person say which file its script is. */
  chooseScript(hook: FoundHook): void;
  bringHook(hook: FoundHook): Promise<boolean>;
  /** Has Tisty keep the files of the assistants, and then offers to bring the ones there are. */
  startUp(): void;
  setSync(on: boolean, agent?: string): void;
  /** Has the person give the folder of another assistant. */
  addAssistant(): void;
  /** Gives those skills to every assistant. */
  giveShort(ids: readonly string[]): void;
  /** Leaves them as they are, and asks no more. */
  leaveShort(ids: readonly string[]): void;
  /** Opens the window of Tisty where the person settles it: nothing here says what they chose. */
  settleDraft(draft: ReviewCard, leaning: ReviewLeaning): void;
  /** Asks the person to let it tell what their assistants propose. */
  seeProposed(): void;
  /** Thinks of whom the skill to make is for. */
  choose(name: string, to: AgentWhom): void;
}

/** A file that did not come in. */
export interface NotIn {
  readonly name: string;
  readonly why: string;
}

export interface FolderRights {
  /** Whether it may make skills and hooks. */
  readonly add: boolean;
  /** Whether it may tell what the assistants propose and open it, or the person is still to be asked for that. */
  readonly decide: boolean;
  readonly asksToDecide: boolean;
  readonly write: boolean;
  /** Whether it may change whom a skill is for. */
  readonly organize: boolean;
  /** Whether it may keep which skills the person leaves as they are. */
  readonly remember: boolean;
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
  /** Whether the files of the assistants were looked for since the window to bring them opened. */
  readonly isLooked: boolean;
  readonly left: readonly NotIn[];
  /** Why what the assistants propose could not be read, or null. */
  readonly proposalsUnread: string | null;
  /** Why the last thing was not done, or null. */
  readonly trouble: string | null;
  readonly words: Speech;
}

export interface FolderWith {
  readonly act: FolderActions;
  /** Draws the page again, after something only its parts know has changed. */
  redraw(): void;
}
