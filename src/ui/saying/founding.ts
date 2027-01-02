import { assistantNamed } from "../../core/assistants.ts";
import { NotBrought } from "../../core/brought.ts";
import { NotCopied, Taken, TooMany } from "../../core/founded.ts";
import { OtherScript } from "../../core/hook-found.ts";
import type { Speech } from "../../words/index.ts";

const COPIED = { empty: "agentRuleEmpty", there: "agentRuleThere", outside: "agentRuleOutside" } as const;
const STAYED = { secret: "agentsRefused_secret", "not-text": "agentsRefused_notText", name: "agentsRefused_name" } as const;

/** Why one was not made, brought, copied or moved, when it is the plugin that knows, or null. */
export function foundingSaid(why: unknown, { t, fill }: Speech): string | null {
  if (why instanceof NotCopied) return fill(COPIED[why.why], assistantNamed(why.to));
  if (why instanceof TooMany) return fill("agentSkillTooMany", why.message);
  if (why instanceof NotBrought) return t(STAYED[why.why]);
  if (why instanceof OtherScript) return fill("agentHookFoundOther", why.message);
  if (!(why instanceof Taken)) return null;
  return why.kind === "hook" ? t("agentHookFoundNameTaken") : fill("agentSkillTaken", why.message);
}
