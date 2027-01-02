import { hearMirrors, seesMirrors } from "../api/mirrors.ts";
import { tellMenu } from "../api/sidebar.ts";
import { menuOf } from "../core/menu.ts";
import { allows, mayBring, onRead, type Read, showTree } from "./show-tree.ts";

let told = "";
let isHearing = false;

/** Tells the menu of the folder which options go where, each time that changes. */
async function keepMenu({ state, folders }: Read): Promise<void> {
  // Without either of these Tisty draws none of them.
  if (!allows.has("ui.bars") || !allows.has("ui.commands")) return;
  const menu = menuOf(state, folders, { brings: mayBring(), syncs: allows.may("mirror.out") });
  const said = JSON.stringify(menu);
  if (said === told) return;
  await tellMenu(menu);
  told = said;
}

/** Reads all again when what the mirrors keep stands another way, whoever moved it. */
async function keepHearing(): Promise<void> {
  if (isHearing || !seesMirrors(allows.has)) return;
  isHearing = true;
  const over = () => {
    isHearing = false;
  };
  await hearMirrors(showTree, over).catch(over);
}

/** What only the page behind the sidebar does, since there is one while the plugin is on. */
export const keepBehind = () =>
  onRead(async (read) => {
    void keepHearing();
    await keepMenu(read);
  });
