import type { FolderCard, ItemChange } from "tisty-api";
import { ASSISTANTS } from "./assistants.ts";
import { homesIn, topOf } from "./held.ts";
import type { Stance } from "./stance.ts";

/** What the person lets the options do. */
export interface Works {
  readonly brings: boolean;
  readonly syncs: boolean;
}

/** The folders in AGENTS of the assistants of this computer, with all there is in them, each with whose it is. */
export function assistantsIn(folders: readonly FolderCard[]): ReadonlyMap<string, string> {
  const { folder: root, home } = homesIn(folders);
  const all = new Map(folders.map((one) => [one.id, one]));
  if (root === null) return new Map();
  const whose = (id: string): string | undefined => {
    const top = all.get((home !== null && topOf(id, home, all)) || (topOf(id, root, all) ?? ""));
    if (!top || top.id === home || top.computer === "other") return undefined;
    return ASSISTANTS.find(([, name]) => name === top.name)?.[0];
  };
  return new Map(
    folders.flatMap(({ id }) => {
      const agent = whose(id);
      return agent === undefined ? [] : [[id, agent] as const];
    }),
  );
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
  const goesIn = (id: string, ids: readonly string[]): ItemChange => ({ kind: "bar", id, folders: ids });
  return [
    shows("sync-all", syncs && !isOn),
    shows("sync-stop", syncs && isOn),
    shows("look-again", brings || syncs),
    goesIn("import", brings ? theirs.map(([id]) => id) : []),
    goesIn("agent-pause", ofThose(true)),
    goesIn("agent-resume", ofThose(false)),
  ];
}
