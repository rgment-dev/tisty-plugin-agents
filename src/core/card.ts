import type {
  AgentLine,
  CardChangedArgs,
  FieldsRead,
  ReviewCard,
} from "tisty-api";
import type { Came } from "./came.ts";
import type { CardFile } from "./card-files.ts";
import type { Carried } from "./carried.ts";
import type { FileCopies } from "./copies.ts";
import type { CopyInto, NotCopied } from "./founded.ts";
import type { Row } from "./held.ts";
import type { Here, Rival, Whose } from "./here.ts";
import type { HookEntry } from "./hook-entries.ts";
import type { Figures } from "./hook-figures.ts";
import type { Hook } from "./hook-links.ts";
import type { Known, Seat } from "./hook-seats.ts";
import type { Mirrored, Waits } from "./mirrors.ts";
import type { Reach } from "./reach.ts";
import type { SkillCopy } from "./skill-copies.ts";
import type { SkillUse } from "./skill-use.ts";

export interface Hooked {
  readonly hook: Hook;
  /** Where it is, this computer first. */
  readonly seats: readonly Seat[];
  readonly known: Known;
  /** What the person had for the same script in the files of their assistants. */
  readonly entries: readonly HookEntry[];
  /** The proposal what it says came from. */
  readonly came: Came | null;
  /** Whether nothing on this computer runs its script, as far as that is known. */
  readonly lacksProgram: boolean;
  /** Null when Tisty does not tell how it runs. */
  readonly figures: Figures | null;
}

/** Whether an assistant may propose a change to it: a memory it writes by itself. */
export const isProposable = ({ kind }: Carried): boolean => kind !== "memory";

export interface CardRead {
  readonly doc: Carried;
  readonly title: string;
  readonly body: string;
  /** What its header says. */
  readonly fields: FieldsRead | null;
  readonly files: readonly CardFile[];
  readonly here: Here;
  readonly whose: Whose;
  /** Whether nothing goes to the assistants, of this document or of any. */
  readonly isOff: boolean;
  readonly reach: Reach;
  /** The other documents that go to its files. */
  readonly rivals: readonly Rival[];
  /** The file its assistant lost the line of, which it reads it through, or null. */
  readonly unled: string | null;
  /** When what the document says was last written, or null when that is not known. */
  readonly changedAt: string | null;
  readonly use?: SkillUse;
  /** Whether how much it is used is missing because the person does not allow it. */
  readonly figuresDenied?: boolean;
  readonly hook?: Hooked;
  readonly hookFailed?: unknown;
  /** What an assistant proposes, as Tisty names it to open where the person decides. */
  readonly proposed?: ReviewCard;
  readonly proposedFailed?: unknown;
  /** How that differs from what the document says now. */
  readonly proposedWords?: Differing;
  /** What opens where the person approves what the document says now, where a file waits for that. */
  readonly unagreed?: Waits;
  /** How that differs from what they last approved. */
  readonly unagreedWords?: Differing;
  /** Why one of those two could not be compared. */
  readonly wordsFailed?: unknown;
  /** What its `agent` field would say by the folder it is in, when it says another computer. */
  readonly byFolder?: readonly string[] | null;
  /** What the mirrors of the plugin keep, or null when Tisty could not tell, and why in `keptFailed`. */
  readonly kept: Mirrored | null;
  readonly keptFailed?: unknown;
  readonly copies: FileCopies;
  /** What reaches this computer, for a document whose change reaches others of it. */
  readonly rows?: readonly Row[];
  /** Where a rule for every assistant would be copied, by assistant, or why not. One that is not here could not be read. */
  readonly copiesInto?: ReadonlyMap<string, CopyInto | NotCopied>;
}

/** How one thing differs from another. */
export interface Differing {
  readonly lines: readonly AgentLine[];
  /** Whether there are more lines than the ones compared. */
  readonly cut: boolean;
  /** Whether the ends of their lines differ too. */
  readonly endings: boolean;
  /** How many passwords or keys are covered in it, whose change is not told. */
  readonly veiled: number;
}

/** How a file differs from what Tisty has of it. */
export interface Compared extends Differing {
  /** Why it could not be compared, or null. */
  readonly unseen: string | null;
}

/** What would change in each folder if a skill were for someone else. */
export interface Plan {
  readonly folders: readonly SkillCopy[];
  /** Why it could not be known, or null. */
  readonly unseen: string | null;
}

/** What the person let the plugin do, on a document that may be locked: a lock keeps its words, and only them. */
export interface Rights {
  readonly isLocked: boolean;
  /** Whether it may keep this document in files of assistants, or out of them. */
  readonly write: boolean;
  /** Whether it may keep up what the other documents write too. */
  readonly spread: boolean;
  /** Whether it may copy a rule to another document. */
  readonly add: boolean;
  /** Whether it may tell where a hook runs, and take it out. */
  readonly hooks: boolean;
  /** Whether what Tisty ran before for the plugin is told: without these two it goes on by itself. */
  readonly knows: boolean;
  /** Whether it may put a hook in the files of its assistants. */
  readonly register: boolean;
  /** Whether it may try a hook. */
  readonly tries: boolean;
  /** Whether it may take out the entries of the person's own, and give them back. */
  readonly settles: boolean;
  /** Whether it may keep from when the person wants the calls of a hook counted. */
  readonly mark: boolean;
  /** Whether it may open where the person decides on a file that changed outside. */
  readonly choose: boolean;
  /** Whether it may tell how such a file differs. */
  readonly see: boolean;
  /** Whether it may tell the copies kept of a file, and put one back. */
  readonly copies: boolean;
  readonly goBack: boolean;
  /** Whether it may read what those files say. */
  readonly files: boolean;
  /** Whether it may change what the header of the document says. */
  readonly organize: boolean;
  /** Whether it may tell what is proposed to a document, and open it to be settled. */
  readonly review: boolean;
  readonly decide: boolean;
  readonly copy: boolean;
  readonly open: boolean;
  /** What the person was never asked for, and the card shows only with it. */
  readonly unasked: {
    readonly see: boolean;
    readonly copies: boolean;
    readonly review: boolean;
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
  write: !locked && may("mirror.out"),
  spread: may("mirror.out"),
  add: may("docs.add"),
  hooks: has("processes.keep"),
  knows: ["mirror.out", "mirror.obeyed"].every(has),
  register: has("processes.keep") && ["mirror.runnable", "mirror.obeyed"].every(has) && ["mirror.out", "store.own"].every(may),
  tries: may("processes.run"),
  settles: has("mirror.runnable"),
  mark: may("store.own"),
  choose: !locked && (has("mirror.out") || has("mirror.in")),
  see: has("reviews.read") && has("mirror.in"),
  copies: has("history.read"),
  goBack: !locked && may("history.restore"),
  files: has("mirror.in"),
  organize: !locked && may("docs.organize"),
  review: has("reviews.read"),
  decide: !locked && has("reviews.read"),
  copy: may("ui.copy"),
  open: may("ui.open"),
  unasked: {
    see: asks("reviews.read"),
    copies: asks("history.read"),
    review: asks("reviews.read"),
    hooks: asks("processes.keep"),
    figures: asks("activity.read"),
  },
});
