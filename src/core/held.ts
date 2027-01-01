import type { DocListed, FolderCard } from "tisty-api";
import { headedIn, type Kind, leafOf } from "./carried.ts";
import { whoseIn } from "./proposed.ts";

/** A document of an assistant, as its header and its folder tell it. */
export interface Row {
  readonly id: string;
  readonly kind: Kind;
  /** Whom it is for: `global`, `shared` or one assistant. */
  readonly level: string;
  readonly name: string;
  readonly label: string;
  /** Whether it is in the folder of no computer, and so for all of them. */
  readonly everyone: boolean;
  /** The skill it is a file of, or null when it is not one. */
  readonly skill: string | null;
}

/** What is in AGENTS. */
export interface Held {
  /** The folder itself, or null while it is not made. */
  readonly folder: string | null;
  /** The one of this computer in it, or null until something of its own is made. */
  readonly home: string | null;
  readonly folders: readonly FolderCard[];
  /** Those neither archived nor a page of another. */
  readonly docs: readonly DocListed[];
  readonly rows: readonly Row[];
}

/** AGENTS and the folder of this computer in it. */
export function homesIn(folders: readonly FolderCard[]): Pick<Held, "folder" | "home"> {
  const ofAgents = new Set(folders.filter(({ computer }) => computer !== null).map(({ id }) => id));
  const root = folders.find(({ id, parent }) => ofAgents.has(id) && !ofAgents.has(parent ?? ""))?.id ?? null;
  const home = folders.find(({ computer, parent }) => root !== null && parent === root && computer === "this")?.id ?? null;
  return { folder: root, home };
}

const skillIn = (kind: Kind, name: string): string | null =>
  kind === "skill" && name.includes("/") ? name.split("/")[0] : null;

function rowOf(doc: DocListed, folders: readonly FolderCard[]): Row | null {
  const head = headedIn(doc);
  if (!head) return null;
  const { kind, level, name, isCode, called } = head;
  const whose = whoseIn(doc.folder, folders)?.computer ?? "everyone";
  return {
    id: doc.id,
    kind,
    level,
    name,
    label: called ?? (isCode ? null : doc.title) ?? leafOf(name),
    everyone: whose === "everyone",
    skill: skillIn(kind, name),
  };
}

export function heldIn(folders: readonly FolderCard[], all: readonly DocListed[]): Held {
  const docs = all.filter((one) => !one.archived && !one.pageOf);
  return { ...homesIn(folders), folders, docs, rows: docs.flatMap((one) => rowOf(one, folders) ?? []) };
}

/** The folder right under that one that holds it however deep, or that one itself. */
export const topOf = (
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

/** The documents in the folder of this computer. */
export const heldHere = ({ folder: root, home, docs, folders: all }: Omit<Held, "rows">): ReadonlySet<string> => {
  if (!root || !home) return new Set();
  const folders = new Map(all.map((one) => [one.id, one]));
  return new Set(docs.filter((one) => topOf(one.folder, root, folders) === home).map((one) => one.id));
};

/** What a new one for all, or for this computer alone, is told apart from by its name. */
export function besideNew(held: Held, everyone: boolean): readonly Row[] {
  if (everyone) return held.rows.filter((one) => one.everyone);
  const here = heldHere(held);
  return held.rows.filter((one) => !one.everyone && here.has(one.id));
}

/** All that reaches this computer. */
export const reachingHere = (held: Held): readonly Row[] => [...besideNew(held, true), ...besideNew(held, false)];
