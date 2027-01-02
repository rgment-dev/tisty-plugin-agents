import type { CommandRunArgs } from "tisty-api";
import { foldersHeld, openAgentsSettings, openPage } from "../api/docs.ts";
import { keptByMirrors } from "../api/mirrors.ts";
import { unlessNot } from "../api/permissions.ts";
import { letRead, placesGiven, runSync, setSync } from "../api/places.ts";
import { assistantsIn } from "../core/menu.ts";
import { spotsIn } from "../core/spots.ts";
import { allows, mayBring, showTree } from "./show-tree.ts";

const synced = (on: boolean, agent?: string) =>
  unlessNot(allows.using("mirror.out", async () => setSync(allows.has, on, await keptByMirrors(allows.has), agent)).finally(showTree));

export const syncAll = () => synced(true);
export const stopAll = () => synced(false);
// From the palette it is run on no folder, and with no assistant it would turn all of them.
const turned = (on: boolean) => async ({ folder }: CommandRunArgs) => {
  const agent = folder && assistantsIn(await foldersHeld()).get(folder);
  return agent ? synced(on, agent) : showOwn();
};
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
