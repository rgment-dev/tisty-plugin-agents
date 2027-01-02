import type { Activity, PlaceCard } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import { ownSkills, shortIn } from "../core/folder.ts";
import { reachingHere, type Row } from "../core/held.ts";
import { type Mirrored, NOT_KEPT } from "../core/mirrors.ts";
import { memoryFolders } from "../core/spots.ts";
import { stanceOf } from "../core/stance.ts";
import type { Seen, SeenHook } from "../core/tree.ts";
import { treeOf } from "../core/tree.ts";
import { type Has, sinceChangeOf, unusedOf } from "./activity.ts";
import { agentsHeld } from "./docs.ts";
import type { Files } from "./files.ts";
import { leftShort } from "./founding.ts";
import { hooksKnown, seatedAs } from "./hooks.ts";
import { keptByMirrors } from "./mirrors.ts";
import { placesGiven } from "./places.ts";

const TREE = "agents";

const ofHook = ({ kind }: Row): boolean => kind === "hook";

async function seen(hooks: readonly Row[], has: Has, kept: Mirrored | null, places: readonly PlaceCard[]): Promise<SeenHook[]> {
  const [counted, known] = await Promise.all([
    sinceChangeOf(hooks.map(({ id }) => id), has).catch((): ReadonlyMap<string, Activity> => new Map()),
    hooks.length > 0 && has("processes.keep") ? hooksKnown(has, kept, places).catch(() => null) : undefined,
  ]);
  const isTold = ["mirror.out", "mirror.obeyed"].every(has);
  return Promise.all(
    hooks.map(async (row) => {
      const hook = { row, seconds: null, counted: counted.get(row.id) };
      if (!known) return { ...hook, seats: known };
      const said = await seatedAs(row.id, known).catch(() => null);
      if (!said) return { ...hook, seats: null };
      const isUntold = !isTold && said.seats[0].state === "waiting";
      return { ...hook, seconds: said.hook.trigger?.timeoutSeconds ?? null, seats: isUntold ? undefined : said.seats };
    }),
  );
}

/** How what Tisty adds to the assistants by itself stands, as its Settings tell it. */
const agentsState = async (has: Has): Promise<Seen["own"]> =>
  has("settings.state") ? (await call("settings.check", { section: "agents" })).state : null;

/** All the sidebar says. */
export async function readSidebar(
  has: Has,
  files: Files,
): Promise<Omit<Seen, "makes" | "opens" | "brings" | "forAll" | "idleFirst">> {
  const [held, own, left, kept, places] = await Promise.all([
    agentsHeld(),
    agentsState(has).catch(() => null),
    leftShort(has),
    keptByMirrors(has).catch(() => null),
    placesGiven().catch(() => []),
  ]);
  const { rows, docs, folders, home } = held;
  const read = { state: stanceOf(held, kept, places), rows, docs, folders };
  const [hooks, idle, offered] = await Promise.all([
    seen(reachingHere(held).filter(ofHook), has, kept, places),
    unusedOf(ownSkills(read), has),
    files.offered({ places, rows, kept: kept ?? NOT_KEPT }, has, ["memory"]).catch(() => []),
  ]);
  return {
    ...read,
    own,
    hooks,
    home,
    short: shortIn(read, places, left).length,
    idle,
    memories: memoryFolders(offered, folders, home),
  };
}

/** Takes options of the plugin out of the menu of the folder. */
export const hideOptions = (ids: readonly string[]) =>
  call("ui.setItems", { items: ids.map((id) => ({ kind: "bar", id, hidden: true })) });
export const drawTree = (all: Seen) => call("tree.show", { tree: TREE, rows: treeOf(all) });
