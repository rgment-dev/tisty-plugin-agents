import type { CommandRunArgs } from "tisty-api";
import { openAgentsSettings, openPage } from "../api/docs.ts";
import { keptByMirrors } from "../api/mirrors.ts";
import { unlessNot } from "../api/permissions.ts";
import { letRead, placesGiven, runSync, setSync } from "../api/places.ts";
import { hideOptions } from "../api/sidebar.ts";
import { spotsIn } from "../core/spots.ts";
import { allows, mayBring, showTree } from "./show-tree.ts";

const maySync = () => allows.may("mirror.out");

/** Each option of the menu, and whether it could do anything. */
const WORKS: readonly (readonly [string, () => boolean])[] = [
  ["import", mayBring],
  ["look-again", () => mayBring() || maySync()],
  ["sync-all", maySync],
  ["sync-stop", maySync],
  ["agent-pause", maySync],
  ["agent-resume", maySync],
];

/** Takes from the menu what the person did not allow. */
export async function trimMenu(): Promise<void> {
  await allows.looked;
  // Without either of these Tisty draws none of them.
  if (!allows.has("ui.bars") || !allows.has("ui.commands")) return;
  const shut = WORKS.filter(([, works]) => !works()).map(([id]) => id);
  if (shut.length > 0) await hideOptions(shut);
}

const synced = (on: boolean, agent?: string) =>
  unlessNot(allows.using("mirror.out", async () => setSync(allows.has, on, await keptByMirrors(allows.has), agent)).finally(showTree));

export const syncAll = () => synced(true);
export const stopAll = () => synced(false);
// From the palette it names no assistant, and with none it would turn all of them.
const turned = (on: boolean) =>
  ({ agent }: CommandRunArgs) =>
    agent ? synced(on, agent) : showOwn();
export const pauseAgent = turned(false);
export const resumeAgent = turned(true);
/** Opens the window to bring files, once the person lets some folder be looked in. */
const brings = (at: "bring" | "bring-new") =>
  unlessNot(
    allows
      .using("files.read", async () => {
        const places = await placesGiven();
        if (spotsIn(places).length === 0 && (await letRead(places)).answer !== "done") return;
        await allows.using("ui.open", () => openPage(at));
      })
      .then(showTree),
  );
export const bringFiles = () => brings("bring");

/** Looks for what is new in the files of the assistants. Where it may not offer to bring them, it only keeps them up. */
export async function lookAgain(): Promise<void> {
  await allows.looked;
  if (mayBring()) return brings("bring-new");
  const syncs = async () => runSync(allows.has, await keptByMirrors(allows.has));
  await unlessNot(allows.using("mirror.out", syncs).then(showTree));
}

const opens = (what: () => Promise<unknown>) => unlessNot(allows.using("ui.open", what));
export const showShort = () => opens(() => openPage("short"));
export const showOwn = () => opens(openAgentsSettings);
