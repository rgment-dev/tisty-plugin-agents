import { hello } from "../../sdk/bridge.ts";
import { oneAtATime } from "../../sdk/line.ts";
import { drawTree, readSidebar } from "../api/sidebar.ts";
import type { Seen } from "../core/tree.ts";
import { wordsIn } from "../words/index.ts";

const BETWEEN_MS = 300;

let last: Omit<Seen, "idleFirst"> | null = null;
let idleFirst = false;

const draw = async (seen: Omit<Seen, "idleFirst">): Promise<void> => {
  last = seen;
  // With none left there is no row to turn it off.
  idleFirst &&= seen.idle.length > 0;
  await drawTree({ ...seen, idleFirst });
};

async function show(): Promise<void> {
  const { permissions } = await hello;
  if (!permissions.includes("ui.trees")) return;
  const makesHooks = permissions.includes("agents.hooks");
  const runs = permissions.includes("ui.commands");
  const writes = runs && permissions.includes("agents.write");
  const opens = permissions.includes("ui.open");
  const read = await readSidebar(makesHooks);
  await draw({
    ...read,
    opens: runs && opens,
    brings: runs && permissions.includes("agents.import"),
    makes: { rules: writes, skills: writes && opens, hooks: runs && makesHooks && opens },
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

/** Tells the sidebar its rows, once for all that is asked while it is being told. */
export const showTree = oneAtATime(async () => {
  try {
    await show();
  } finally {
    await new Promise((done) => setTimeout(done, BETWEEN_MS));
  }
});
