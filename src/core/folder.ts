import type {
  AgentDoc,
  AgentFound,
  AgentKind,
  AgentPlace,
  AgentRow,
  AgentsState,
  AgentWhom,
  DocCard,
  FolderCard,
  HookAgent,
  HookListed,
  PlaceCard,
  ReviewCard,
} from "tisty-api";
import type { Mirrored } from "./mirrors.ts";
import { touched } from "./places.ts";
import { isOfAssistants } from "./proposed.ts";
import { type ShortSkill, shortOfClaude } from "./skill-copies.ts";
import { heads, skillsIn } from "./skill-folders.ts";
import { SYNCED_PLACES } from "./suggested.ts";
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
export const ASKS = ["skill", "skill-here", "hook", "found", "short"] as const;
export type Asks = (typeof ASKS)[number];
/** The part of the page it opens at, for the skills nobody used. */
export const IDLE = "idle";

/** All the page of the folder says. What could not be read of it is empty, and the rest stands without it. */
export interface FolderRead {
  readonly state: AgentsState;
  readonly rows: readonly AgentRow[];
  readonly folders: readonly FolderCard[];
  readonly docs: readonly DocCard[];
  /** What the assistants propose, to change or to make, as Tisty names it to open where the person decides. */
  readonly proposals: readonly ReviewCard[];
  readonly proposalsFailed?: unknown;
  /** How many files of the assistants could still be brought. */
  readonly filesWaiting: number;
  /** How many of them came since the person last looked. */
  readonly filesNew: number;
  /** The folders whose memories have not been brought. */
  readonly memoriesWaiting: readonly string[];
  /** The skills for all that some assistant does not get, but for the ones the person left so. */
  readonly short: readonly ShortSkill[];
  /** The skills only for this computer that nobody used in a month, of the ones whose use can be seen. */
  readonly idle: readonly AgentRow[];
  readonly hookAgents: readonly HookAgent[];
  /** What the mirrors of the plugin keep, or null when Tisty could not tell. */
  readonly kept: Mirrored | null;
  /** The folders the person gave the plugin. */
  readonly places: readonly PlaceCard[];
}

/** Whether the folder of some assistant was not given yet. */
export const lacksAny = (places: readonly PlaceCard[]): boolean =>
  SYNCED_PLACES.some(({ place }) => !places.some((one) => one.place === place));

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
/** The folder of what is for all the computers of the person, as Tisty names it. */
export const GLOBAL = "Global";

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

/** The documents this computer writes to a file: the ones for every computer and its own. */
export function writtenHere({ state, rows, docs, folders: all }: FolderRead): readonly AgentRow[] {
  const root = state.folder;
  if (!root || stageOf(state) !== "syncs") return [];
  const folders = new Map(all.map((one) => [one.id, one]));
  const within = new Map(docs.map((one) => [one.id, one.folder]));
  return rows.filter(
    ({ id, everyone }) =>
      within.has(id) &&
      (everyone || (state.home && topOf(within.get(id) ?? null, root, folders) === state.home)),
  );
}

type Held = Pick<FolderRead, "state" | "rows" | "docs" | "folders">;

const heldHere = ({ state: { folder: root, home }, docs, folders: all }: Omit<Held, "rows">): ReadonlySet<string> => {
  if (!root || !home) return new Set();
  const folders = new Map(all.map((one) => [one.id, one]));
  return new Set(docs.filter((one) => topOf(one.folder, root, folders) === home).map((one) => one.id));
};

/** The skills for all that Claude does not get, but for the ones the person left so. Before the first yes there is nothing to get. */
export const shortIn = (read: Held, places: readonly PlaceCard[], left: ReadonlySet<string>): readonly ShortSkill[] =>
  read.state.consented
    ? shortOfClaude([...besideNew(read, true), ...besideNew(read, false)], places).filter(({ id }) => !left.has(id))
    : [];

/** What a new one for all, or for this computer alone, is told apart from by its name. */
export function besideNew(read: Held, everyone: boolean): readonly AgentRow[] {
  if (everyone) return read.rows.filter((one) => one.everyone);
  const here = heldHere(read);
  return read.rows.filter((one) => !one.everyone && here.has(one.id));
}

const isAttached = ({ name, skill }: AgentRow): boolean => skill !== null && !name.endsWith("SKILL.md");

/** The files a skill carries along, which may be hundreds, go after what the person writes. */
export const inTurn = (rows: readonly AgentRow[]): readonly AgentRow[] => [
  ...rows.filter((one) => !isAttached(one)),
  ...rows.filter(isAttached),
];

/** Why a document waits for the person: its files changed outside, its words need their yes, it is not applied here, or they have to choose. */
export const WHYS = ["outside", "approve", "apply", "settle"] as const;
export type Why = (typeof WHYS)[number];

const WAITS_HERE: Partial<Record<AgentDoc["here"], Why>> = {
  "not-agreed": "approve",
  waiting: "apply",
  "approved-waiting": "apply",
  contested: "settle",
  apart: "settle",
  "placed-by-agent": "settle",
};

export interface Awaiting {
  readonly id: string;
  readonly label: string;
  readonly whys: readonly Why[];
  /** The files that changed outside Tisty. */
  readonly changed: readonly AgentPlace[];
  readonly places: readonly AgentPlace[];
  readonly level: string;
}

export interface Awaited {
  readonly docs: readonly Awaiting[];
  /** Whether every document could be read, so that none waits but the ones in `docs`. */
  readonly isWhole: boolean;
}

/** The documents the assistants propose to change. */
export const changesIn = (proposals: readonly ReviewCard[]): ReadonlySet<string> =>
  new Set(proposals.flatMap(({ kind, of }) => (kind === "change" && of?.doc ? [of.doc] : [])));

/** What they ask to make. */
export const draftsIn = (proposals: readonly ReviewCard[]): readonly ReviewCard[] =>
  proposals.filter((one) => one.kind === "new" && isOfAssistants(one));

export function awaitingIn(
  id: string,
  { label, places, here, level }: AgentDoc,
  isProposed = false,
): Awaiting | null {
  const changed = places.filter(touched);
  const found = new Set<Why | undefined>([
    changed.length > 0 ? "outside" : undefined,
    isProposed ? "approve" : undefined,
    WAITS_HERE[here],
  ]);
  const whys = WHYS.filter((one) => found.has(one));
  return whys.length > 0 ? { id, label, whys, changed, places, level } : null;
}

/** How many files changed outside. One made of several documents is told by each of them, and is one file. */
export const filesChanged = (docs: readonly Awaiting[]): number =>
  new Set(docs.flatMap(({ changed }) => changed.map(({ path }) => path))).size;

const reads = (places: readonly AgentPlace[], { id, name }: AgentFound): boolean =>
  places.some((one) => one.agent === id || one.readers.includes(name));

// With no file yet, whom it is for is all there is to go by. The folder several share is not read by Claude.
const isFor = ({ level, places }: Awaiting, agent: AgentFound): boolean => {
  if (places.length > 0) return reads(places, agent);
  return level === "global" || level === agent.id || (level === "shared" && agent.id !== "claude");
};

export type Kept = "paused" | "outside" | "waits" | "kept" | "unknown";

/** How the files of an assistant stand. It is only said to be kept up once each document was looked at and none waits. */
export function keptOf(agent: AgentFound, awaited: Awaited | null): Kept {
  if (!agent.on) return "paused";
  const docs = awaited?.docs ?? [];
  if (docs.some((one) => reads(one.changed, agent))) return "outside";
  if (docs.some((one) => one.whys.some((why) => why !== "outside") && isFor(one, agent)))
    return "waits";
  return awaited?.isWhole ? "kept" : "unknown";
}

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

/** The skills only for this computer, each by the file that heads it. */
export function ownSkills(read: Held): readonly AgentRow[] {
  const { rows } = read;
  const here = heldHere(read);
  const skills = skillsIn(rows.filter((one) => one.kind === "skill"));
  return rows.filter(
    (row) =>
      row.kind === "skill" &&
      !row.everyone &&
      here.has(row.id) &&
      heads(row, skills.get(row.id) ?? ""),
  );
}
