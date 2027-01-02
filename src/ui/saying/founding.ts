import { assistantNamed } from "../../core/assistants.ts";
import { NotCopied, Taken, TooMany } from "../../core/founded.ts";
import type { Speech } from "../../words/index.ts";

const COPIED = { empty: "agentRuleEmpty", there: "agentRuleThere", outside: "agentRuleOutside" } as const;

/** Why one was not made, copied or moved, when it is the plugin that knows, or null. */
export function foundingSaid(why: unknown, { t, fill }: Speech): string | null {
  if (why instanceof NotCopied) return fill(COPIED[why.why], assistantNamed(why.to));
  if (why instanceof TooMany) return fill("agentSkillTooMany", why.message);
  if (!(why instanceof Taken)) return null;
  return why.kind === "hook" ? t("agentHookFoundNameTaken") : fill("agentSkillTaken", why.message);
}
