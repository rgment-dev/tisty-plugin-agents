import type {
  AgentChanges,
  AgentDoc,
  AgentLine,
  AgentRow,
  CardChangedArgs,
  HookAgent,
  HookLook,
  ReviewCard,
  SkillFolder,
} from "tisty-api";
import type { FileCopies } from "./copies.ts";
import type { CopyInto } from "./founded.ts";
import type { Figures } from "./hook-figures.ts";
import type { Mirrored, Waits } from "./mirrors.ts";
import type { SkillUse } from "./skill-use.ts";

export interface Hooked {
  readonly look: HookLook;
  /** Null when Tisty does not tell how it runs. */
  readonly figures: Figures | null;
}

/** Whether what is proposed there is told and settled as any other change that waits. A yes to a hook also registers it, which only the calls of its own do. */
export const isReviewed = ({ proposal, kind }: AgentDoc): boolean => proposal !== null && kind !== "hook";

export interface CardRead {
  readonly doc: AgentDoc;
  /** Null when it could not be read, and why in `bodyFailed`: the rest of the card stands without it. */
  readonly body: string | null;
  readonly bodyFailed?: unknown;
  readonly use?: SkillUse;
  /** Whether how much it is used is missing because the person does not allow it. */
  readonly figuresDenied?: boolean;
  readonly hook?: Hooked;
  readonly hookFailed?: unknown;
  /** The words that wait for the person, or null when none do or they could not be read. */
  readonly changes?: AgentChanges | null;
  readonly changesFailed?: unknown;
  /** What an assistant proposes, as Tisty names it to open where the person decides. */
  readonly review?: ReviewCard;
  /** What the mirrors of the plugin keep, or null when Tisty could not tell. */
  readonly kept: Mirrored | null;
  readonly copies: FileCopies;
  /** What waits for the person in each of its files, by its path. */
  readonly waits: ReadonlyMap<string, Waits>;
  /** What the folder holds, for a document whose change reaches others of it. */
  readonly rows?: readonly AgentRow[];
  /** Where a rule for every assistant would be copied, by assistant. One that is not here is asked for with the call of before. */
  readonly copiesInto?: ReadonlyMap<string, CopyInto>;
  /** The assistants a hook can be for. */
  readonly hookAgents?: readonly HookAgent[];
}

/** How a file differs from what Tisty has of it. */
export interface Compared {
  readonly lines: readonly AgentLine[];
  /** Whether there are more lines than the ones compared. */
  readonly cut: boolean;
  /** Whether the ends of their lines differ too. */
  readonly endings: boolean;
  /** How many passwords or keys are covered in it, whose change is not told. */
  readonly veiled: number;
  /** Why it could not be compared, or null. */
  readonly unseen: string | null;
}

/** What would change in each folder if a skill were for someone else. */
export interface Plan {
  readonly folders: readonly SkillFolder[];
  /** Why it could not be known, or null. */
  readonly unseen: string | null;
}

/** What the person let the plugin do, on a document that may be locked: a lock keeps its words, and only them. */
export interface Rights {
  readonly isLocked: boolean;
  /** Whether it may change this document or whom it is for. */
  readonly write: boolean;
  /** Whether it may write in other documents and files on its account. */
  readonly spread: boolean;
  readonly hooks: boolean;
  /** Whether it may keep from when the person wants the calls of a hook counted. */
  readonly mark: boolean;
  /** Whether it may open where the person decides on a file that changed outside. */
  readonly choose: boolean;
  /** Whether it may tell how such a file differs. */
  readonly see: boolean;
  /** Whether it may tell the copies kept of a file, and put one back. */
  readonly copies: boolean;
  readonly goBack: boolean;
  /** Whether it may settle what only the calls of the assistants do: a hook, words not approved, a folder apart. */
  readonly settle: boolean;
  readonly seesSettling: boolean;
  /** Whether it may tell what is proposed to a rule or a skill, and open it to be settled. */
  readonly review: boolean;
  readonly decide: boolean;
  readonly copy: boolean;
  readonly open: boolean;
  /** What the person was never asked for, and the card shows only with it. */
  readonly unasked: {
    readonly see: boolean;
    readonly copies: boolean;
    readonly review: boolean;
    readonly settle: boolean;
    readonly hooks: boolean;
    readonly figures: boolean;
  };
}

/** What is given, and what is offered since the person is asked for it as they use it. */
interface Permitted {
  has(permission: string): boolean;
  asks(permission: string): boolean;
  may(permission: string): boolean;
}

export const rightsOf = (
  { locked }: Pick<CardChangedArgs, "locked">,
  { has, asks, may }: Permitted,
): Rights => ({
  isLocked: locked,
  write: !locked && may("agents.write"),
  spread: may("agents.write"),
  hooks: has("agents.hooks"),
  mark: may("store.own"),
  choose: !locked && (has("mirror.out") || has("mirror.in")),
  see: has("reviews.read") && has("mirror.in"),
  copies: has("history.read"),
  goBack: !locked && may("history.restore"),
  settle: !locked && has("agents.resolve"),
  seesSettling: has("agents.resolve"),
  review: has("reviews.read"),
  decide: !locked && has("reviews.read"),
  copy: may("ui.copy"),
  open: may("ui.open"),
  unasked: {
    see: asks("reviews.read"),
    copies: asks("history.read"),
    review: asks("reviews.read"),
    settle: asks("agents.resolve"),
    hooks: asks("agents.hooks"),
    figures: asks("activity.read"),
  },
});
