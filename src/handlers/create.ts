import { Refused } from "../../sdk/bridge.ts";
import { agentRows } from "../api/agents.ts";
import { openDoc, openPage } from "../api/docs.ts";
import { createRule } from "../api/founding.ts";
import { unlessNot } from "../api/permissions.ts";
import { Taken } from "../core/founded.ts";
import type { Used } from "../core/used.ts";
import { allows, showTree } from "./show-tree.ts";

async function opened(creating: Promise<{ readonly id?: string | null }>): Promise<void> {
  const { id } = await creating;
  showTree();
  // It is made by now, and a command that fails has Tisty say that nothing was done.
  if (id) await allows.using("ui.open", () => openDoc(id)).catch(() => undefined);
}

const asked = (what: string, needs: Used): Promise<void> =>
  unlessNot(allows.using(needs, () => allows.using("ui.open", () => openPage(what))));

/** An assistant with one rules file has one rule for all computers at most: once it is there, a new one opens it. */
async function openThere(level: string, why: unknown): Promise<void> {
  if (!(why instanceof Taken) && !(why instanceof Refused && why.why === "unfit")) throw why;
  const rows = await agentRows();
  const there = rows.find((one) => one.kind === "rule" && one.everyone && one.level === level);
  if (!there) throw why;
  await allows.using("ui.open", () => openDoc(there.id));
}

/** What each + of the sidebar makes. A rule is Tisty's to ask for, and what they accept opens. */
export const newRule = ({ choice }: { readonly choice?: string | null }) => {
  const level = choice ?? "global";
  const made = allows.using("docs.add", () => createRule(level));
  return unlessNot(opened(made).catch((why: unknown) => openThere(level, why)));
};
/** A skill or a hook needs words first: the page of the folder asks for them. */
export const newSkill = () => asked("skill", "docs.add");
export const newSkillHere = () => asked("skill-here", "docs.add");
/** Without it, one of the assistants can still be brought. */
export const newHook = async () => {
  await allows.looked;
  return allows.may("docs.add") ? asked("hook", "docs.add") : asked("found", "agents.hooks");
};
