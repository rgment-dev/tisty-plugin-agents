import type {
  AgentDraft,
  AgentKind,
  AgentRow,
  AgentsMeters,
  AgentsState,
  AgentWhom,
  DocCard,
  FolderCard,
  HookAgent,
  HookListed,
  SkillReader,
  SkillShort,
} from "tisty-api";
import { heads, skillsIn } from "./skill-folders.ts";
import { meterFor } from "./skill-use.ts";
import type { Trigger } from "./trigger.ts";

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

/** The windows of the page, each asking before Tisty asks for the yes. The manifest names them too. */
export const ASKS = ["skill", "skill-here", "hook", "found"] as const;
export type Asks = (typeof ASKS)[number];

/** All the page of the folder says. What could not be read of it is empty, and the rest stands without it. */
export interface FolderRead {
  readonly state: AgentsState;
  readonly rows: readonly AgentRow[];
  readonly folders: readonly FolderCard[];
  readonly docs: readonly DocCard[];
  readonly drafts: readonly AgentDraft[];
  readonly draftsFailed?: unknown;
  /** How many files of the assistants could still be brought. */
  readonly filesWaiting: number;
  /** The folders whose memories have not been brought. */
  readonly memoriesWaiting: readonly string[];
  readonly short: readonly SkillShort[];
  /** Who has a folder of skills of its own, and gets none of the ones for all until the person says so. */
  readonly unasked: readonly SkillReader[];
  readonly meters: AgentsMeters | null;
  readonly hookAgents: readonly HookAgent[];
}

export type Stage = "unbrought" | "brought" | "syncs";

export function stageOf({ folder, consented, allOn, held }: AgentsState): Stage {
  if (!folder) return "unbrought";
  if (consented && allOn) return "syncs";
  return held > 0 || consented ? "brought" : "unbrought";
}

export interface Paper {
  readonly id: string;
  readonly label: string;
  readonly kind: AgentKind | null;
  readonly changedAt: string | null;
  /** The folder it is in, when that is not the one of its shelf. */
  readonly within: string;
}

/** A folder right under AGENTS, with all it holds however deep. */
export interface Shelf {
  readonly id: string;
  readonly name: string;
  readonly papers: readonly Paper[];
  readonly awaitsMemory: boolean;
}

const KINDS: readonly (AgentKind | null)[] = ["rule", "skill", "hook", "memory", null];
const GLOBAL = "Global";

const topOf = (
  id: string | null,
  root: string,
  folders: ReadonlyMap<string, FolderCard>,
): string | null => {
  const seen = new Set<string>();
  for (let at = id; at !== null && !seen.has(at); at = folders.get(at)?.parent ?? null) {
    seen.add(at);
    if (at === root || folders.get(at)?.parent === root) return at;
  }
  return null;
};

/** The skills by the file each is found by: the others of its folder are parts of it. */
const partsOf = (rows: readonly AgentRow[]): ReadonlySet<string> => {
  const skills = skillsIn(rows.filter((one) => one.kind === "skill"));
  const named = (row: AgentRow) => `${row.level}/${skills.get(row.id) ?? row.name}`;
  const headed = new Set(
    rows.filter((row) => heads(row, skills.get(row.id) ?? "")).map(named),
  );
  return new Set(
    rows
      .filter((row) => row.kind === "skill" && headed.has(named(row)))
      .filter((row) => !heads(row, skills.get(row.id) ?? ""))
      .map((row) => row.id),
  );
};

const inOrder = (one: Paper, two: Paper): number =>
  KINDS.indexOf(one.kind) - KINDS.indexOf(two.kind) || one.label.localeCompare(two.label);

/** The folders of AGENTS as they are read: the one for all first, then this computer's, and one with nothing is left out. */
export function shelvesOf(read: FolderRead): readonly Shelf[] {
  const { state, rows, docs, memoriesWaiting } = read;
  const root = state.folder;
  if (!root) return [];
  const folders = new Map(read.folders.map((one) => [one.id, one]));
  const own = new Map(rows.map((one) => [one.id, one]));
  const parts = partsOf(rows);
  const held = new Map<string, Paper[]>();
  for (const doc of docs) {
    const top = topOf(doc.folder, root, folders);
    if (top === null || parts.has(doc.id)) continue;
    const row = own.get(doc.id);
    const within = doc.folder === top ? "" : (folders.get(doc.folder ?? "")?.name ?? "");
    const paper = {
      id: doc.id,
      label: row?.label ?? doc.title ?? "",
      kind: row?.kind ?? null,
      changedAt: doc.changedAt,
      within: row?.kind === "skill" ? "" : within,
    };
    held.set(top, [...(held.get(top) ?? []), paper]);
  }
  const waitsIn = new Set(memoriesWaiting.map((id) => topOf(id, root, folders)));
  const rank = ({ id, name }: Shelf): number => {
    if (id === root) return -1;
    if (name === GLOBAL) return 0;
    return id === state.home ? 1 : 2;
  };
  const tops = [root, ...read.folders.filter((one) => one.parent === root).map((one) => one.id)];
  return tops
    .map((id) => ({
      id,
      name: folders.get(id)?.name ?? "",
      papers: [...(held.get(id) ?? [])].sort(inOrder),
      awaitsMemory: waitsIn.has(id),
    }))
    .filter((one) => one.papers.length > 0 || one.awaitsMemory)
    .sort((one, two) => rank(one) - rank(two) || one.name.localeCompare(two.name));
}

/** The skills nobody used in a month, of the ones whose use can be seen. */
export function idleSkills({ rows, meters }: FolderRead): readonly AgentRow[] {
  if (!meters?.countsSkills) return [];
  const skills = skillsIn(rows.filter((one) => one.kind === "skill"));
  return rows.filter((row) => {
    if (row.kind !== "skill" || !heads(row, skills.get(row.id) ?? "")) return false;
    const meter = meterFor(meters.skills, skills.get(row.id) ?? "");
    return meter?.uses === 0 && meter.unseenIn.length === 0;
  });
}
