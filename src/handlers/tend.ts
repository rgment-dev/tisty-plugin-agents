import type { CommandRunArgs } from "tisty-api";
import { hello } from "../../sdk/bridge.ts";
import * as agents from "../api/agents.ts";
import { openAgentsSettings, openPage } from "../api/docs.ts";
import { hideOptions } from "../api/sidebar.ts";
import { showTree } from "./show-tree.ts";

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
  const { permissions } = await hello;
  const has = (id: string) => permissions.includes(id);
  // Without either of these Tisty draws none of them.
  if (!has("ui.bars") || !has("ui.commands")) return;
  const shut = NEEDS.filter(([, any]) => !any.some(has)).map(([id]) => id);
  if (shut.length > 0) await hideOptions(shut);
}

const thenShown = async (asked: Promise<unknown>): Promise<void> => {
  await asked;
  showTree();
};

export const syncAll = () => thenShown(agents.setSync(true));
export const stopAll = () => thenShown(agents.setSync(false));
// From the palette it names no assistant, and with none it would turn all of them.
const turned = (on: boolean) =>
  ({ agent }: CommandRunArgs) =>
    agent ? thenShown(agents.setSync(on, agent)) : showOwn();
export const pauseAgent = turned(false);
export const resumeAgent = turned(true);
export const bringFiles = () => thenShown(agents.openImport());

/** Looks for what is new in the files of the assistants. Where it may not offer to bring them, it only keeps them up. */
export async function lookAgain(): Promise<void> {
  const { permissions } = await hello;
  if (!permissions.includes("agents.import")) return thenShown(agents.runSync());
  await thenShown(agents.lookAgain());
}

const opens = async (asked: Promise<unknown>): Promise<void> => {
  await asked;
};
export const showShort = () => opens(openPage("short"));
export const showOwn = () => opens(openAgentsSettings());
