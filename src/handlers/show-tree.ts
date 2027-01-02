import { Refused } from "../../sdk/bridge.ts";
import { oneAtATime } from "../../sdk/line.ts";
import { filesOfAssistants } from "../api/files.ts";
import { allowed } from "../api/permissions.ts";
import { drawTree, readSidebar } from "../api/sidebar.ts";
import type { Seen } from "../core/tree.ts";
import { wordsIn } from "../words/index.ts";

const BETWEEN_MS = 300;

/** What the person gave the plugin, for its sidebar and its commands. */
export const allows = allowed(() => showTree());

/** Whether it may offer the files of the assistants: to look for them, to show them and to make them documents. */
export const mayBring = () => (["files.read", "ui.open", "docs.add"] as const).every(allows.may);
const files = filesOfAssistants();

export type Read = Awaited<ReturnType<typeof readSidebar>>;
let along: ((read: Read) => Promise<void>) | null = null;

/** Hands over all that is read for the rows too, so that it is not read twice. */
export const onRead = (run: (read: Read) => Promise<void>): void => {
  along = run;
};

let last: Omit<Seen, "idleFirst"> | null = null;
let idleFirst = false;

const draw = async (seen: Omit<Seen, "idleFirst">): Promise<void> => {
  last = seen;
  // With none left there is no row to turn it off.
  idleFirst &&= seen.idle.length > 0;
  await drawTree({ ...seen, idleFirst });
};

async function show(): Promise<void> {
  await allows.ready;
  const draws = allows.has("ui.trees");
  if (!draws && !along) return;
  const runs = allows.has("ui.commands");
  const opens = allows.may("ui.open");
  const adds = runs && opens && allows.may("docs.add");
  const read = await readSidebar(allows.has, files);
  // The rows are told all the same when Tisty does not take what goes along.
  void along?.(read).catch(() => {});
  if (!draws) return;
  await draw({
    ...read,
    opens: runs && opens,
    brings: runs && mayBring(),
    makes: { rules: runs && allows.may("docs.add"), skills: adds, hooks: adds },
    forAll: wordsIn(document.documentElement.lang).t("agentForAll"),
  });
}

/** Puts first the skills nobody used, or back in their place, over what was last read. */
export async function turnIdle(): Promise<void> {
  if (!last) return;
  const was = idleFirst;
  idleFirst = !was;
  try {
    await draw(last);
  } catch (why) {
    idleFirst = was;
    throw why;
  }
}

/** Tells the sidebar its rows, once for all that is asked while it is being told, and again when Tisty was busy for it. */
export const showTree = oneAtATime(async () => {
  try {
    await show();
  } catch (why) {
    if (!(why instanceof Refused) || why.why !== "busy") throw why;
    showTree();
  } finally {
    await new Promise((done) => setTimeout(done, BETWEEN_MS));
  }
});
