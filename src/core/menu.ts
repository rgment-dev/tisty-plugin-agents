import type { FolderCard, ItemChange } from "tisty-api";
import { ASSISTANTS } from "./assistants.ts";
import { homesIn, topOf } from "./held.ts";
import type { Stance } from "./stance.ts";

// Tisty refuses the whole menu when an option names more.
const MOST_FOLDERS = 200;

/** What the person lets the options do. */
export interface Works {
  readonly brings: boolean;
  readonly syncs: boolean;
}

/** The folders in AGENTS of the assistants of this computer, with all there is in them, each with whose it is: their own first. */
export function assistantsIn(folders: readonly FolderCard[]): ReadonlyMap<string, string> {
  const { folder: root, home } = homesIn(folders);
  const all = new Map(folders.map((one) => [one.id, one]));
  if (root === null) return new Map();
  const whose = (id: string) => {
    const top = all.get((home !== null && topOf(id, home, all)) || (topOf(id, root, all) ?? ""));
    if (!top || top.id === home || top.computer === "other") return undefined;
    const agent = ASSISTANTS.find(([, name]) => name === top.name)?.[0];
    return agent === undefined ? undefined : { id, agent, isOwn: top.id === id };
  };
  const theirs = folders.flatMap(({ id }) => whose(id) ?? []);
  const ordered = [...theirs.filter((one) => one.isOwn), ...theirs.filter((one) => !one.isOwn)];
  return new Map(ordered.map(({ id, agent }) => [id, agent]));
}

/** Which options the menu of each folder takes, as things stand. */
export function menuOf(
  { held, consented, allOn, agents }: Stance,
  folders: readonly FolderCard[],
  { brings, syncs }: Works,
): readonly ItemChange[] {
  const isFounded = held > 0 || consented;
  const isOn = consented && allOn;
  const theirs = [...assistantsIn(folders)];
  const ofThose = (on: boolean) => {
    const those = new Set(agents.filter((one) => one.on === on).map(({ id }) => id));
    return syncs && isOn ? theirs.filter(([, agent]) => those.has(agent)).map(([id]) => id) : [];
  };
  const shows = (id: string, does: boolean): ItemChange => ({ kind: "bar", id, hidden: !(isFounded && does) });
  const goesIn = (id: string, ids: readonly string[]): ItemChange => ({
    kind: "bar",
    id,
    folders: ids.slice(0, MOST_FOLDERS),
  });
  return [
    shows("sync-all", syncs && !isOn),
    shows("sync-stop", syncs && isOn),
    shows("look-again", brings || syncs),
    goesIn("import", brings ? theirs.map(([id]) => id) : []),
    goesIn("agent-pause", ofThose(true)),
    goesIn("agent-resume", ofThose(false)),
  ];
}
