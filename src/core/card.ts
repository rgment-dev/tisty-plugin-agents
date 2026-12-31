import type {
  AgentChanges,
  AgentDoc,
  AgentLine,
  AgentRow,
  CardChangedArgs,
  HookAgent,
  HookLook,
  HookMeter,
  MeterPeriod,
  ReviewCard,
  SkillFolder,
  SkillMeter,
} from "tisty-api";
import type { FileCopies } from "./copies.ts";
import type { CopyInto } from "./founded.ts";
import type { Mirrored } from "./mirrors.ts";

export interface Hooked {
  readonly look: HookLook;
  readonly meter?: HookMeter;
  readonly measured: boolean;
  /** Which of its calls the meter counts. */
  readonly period: MeterPeriod;
}

/** Whether what is proposed there is told and settled as any other change that waits. A yes to a hook also registers it, which only the calls of its own do. */
export const isReviewed = ({ proposal, kind }: AgentDoc): boolean => proposal !== null && kind !== "hook";

export interface CardRead {
  readonly doc: AgentDoc;
  /** Null when it could not be read, and why in `bodyFailed`: the rest of the card stands without it. */
  readonly body: string | null;
  readonly bodyFailed?: unknown;
  readonly meter?: SkillMeter;
  readonly hook?: Hooked;
  readonly hookFailed?: unknown;
  /** The words that wait for the person, or null when none do or they could not be read. */
  readonly changes?: AgentChanges | null;
  readonly changesFailed?: unknown;
  /** What an assistant proposes, as Tisty names it to open where the person decides. */
  readonly review?: ReviewCard;
  /** What the mirrors of the plugin keep, or null when Tisty could not tell. */
  readonly kept: Mirrored | null;
  /** The copies of its files that any file has. One that is not here is asked for as one of the assistants. */
  readonly copies: FileCopies;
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
  /** All the file says, when Tisty compares none of it, or null. */
  readonly whole: string | null;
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
  readonly choose: boolean;
  readonly see: boolean;
  /** Whether it may tell what is proposed to a rule or a skill, and open it to be settled. */
  readonly review: boolean;
  readonly decide: boolean;
  readonly copy: boolean;
  readonly open: boolean;
  /** What the person was never asked for, and the card shows only with it. */
  readonly unasked: { readonly see: boolean; readonly review: boolean; readonly hooks: boolean };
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
  choose: !locked && has("agents.resolve"),
  see: has("agents.resolve"),
  review: has("reviews.read"),
  decide: !locked && has("reviews.read"),
  copy: may("ui.copy"),
  open: may("ui.open"),
  unasked: { see: asks("agents.resolve"), review: asks("reviews.read"), hooks: asks("agents.hooks") },
});
