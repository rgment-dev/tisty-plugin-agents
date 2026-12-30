import type { CommandRunArgs } from "tisty-api";
import * as agents from "../api/agents.ts";
import { openAgentsSettings, openPage } from "../api/docs.ts";
import { keptByMirrors } from "../api/mirrors.ts";
import { unlessNot } from "../api/permissions.ts";
import { hideOptions } from "../api/sidebar.ts";
import { allows, showTree } from "./show-tree.ts";

/** Each option of the menu, by the permissions that make it work: any of them is enough. */
const NEEDS: readonly (readonly [string, readonly string[]])[] = [
  ["import", ["agents.import"]],
  ["look-again", ["agents.import", "agents.write"]],
  ["sync-all", ["agents.write"]],
  ["sync-stop", ["agents.write"]],
  ["agent-pause", ["agents.write"]],
  ["agent-resume", ["agents.write"]],
];

/** Takes from the menu what the person did not allow. */
export async function trimMenu(): Promise<void> {
  await allows.looked;
  // Without either of these Tisty draws none of them.
  if (!allows.has("ui.bars") || !allows.has("ui.commands")) return;
  const shut = NEEDS.filter(([, any]) => !any.some(allows.may)).map(([id]) => id);
  if (shut.length > 0) await hideOptions(shut);
}

const thenShown = (asked: Promise<unknown>): Promise<void> => unlessNot(asked.then(showTree));
const synced = (on: boolean, agent?: string) =>
  unlessNot(allows.using("agents.write", async () => agents.setSync(on, agent, await keptByMirrors(allows.has))).finally(showTree));

export const syncAll = () => synced(true);
export const stopAll = () => synced(false);
// From the palette it names no assistant, and with none it would turn all of them.
const turned = (on: boolean) =>
  ({ agent }: CommandRunArgs) =>
    agent ? synced(on, agent) : showOwn();
export const pauseAgent = turned(false);
export const resumeAgent = turned(true);
export const bringFiles = () => thenShown(allows.using("agents.import", agents.openImport));

/** Looks for what is new in the files of the assistants. Where it may not offer to bring them, it only keeps them up. */
export async function lookAgain(): Promise<void> {
  await allows.looked;
  await thenShown(
    allows.may("agents.import")
      ? allows.using("agents.import", agents.lookAgain)
      : allows.using("agents.write", async () => agents.runSync(await keptByMirrors(allows.has))),
  );
}

const opens = (what: () => Promise<unknown>) => unlessNot(allows.using("ui.open", what));
export const showShort = () => opens(() => openPage("short"));
export const showOwn = () => opens(openAgentsSettings);
