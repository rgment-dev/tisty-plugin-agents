import type { Fault, skillOf } from "../../core/skill-head.ts";
import { type SkillUse, tokensIn } from "../../core/skill-use.ts";
import { lastSaid, numbered } from "../../words/format.ts";
import type { Speech } from "../../words/index.ts";

function byWhom({ byAgent, byPerson }: SkillUse, words: Speech): string | null {
  if (byAgent > 0 && byPerson > 0)
    return words.fill("skillUseBy", numbered(words, byAgent), numbered(words, byPerson));
  if (byAgent > 0) return words.perCount("skillUseAgentOnly", byAgent);
  return byPerson > 0 ? words.perCount("skillUseYouOnly", byPerson) : null;
}

export const usesSaid = (use: SkillUse, words: Speech, now = new Date()): string =>
  use.uses === 0
    ? words.t("skillUseNone")
    : [
        words.perCount("skillUses", use.uses),
        use.lastAt && words.fill("skillUseLast", lastSaid(words, use.lastAt, now)),
        byWhom(use, words),
      ]
        .filter(Boolean)
        .join(" · ");

export const unseenSaid = ({ unseen }: SkillUse, { fill }: Speech): string | null =>
  unseen.length === 0 ? null : fill("skillUseUnseen", unseen.join(", "));

export const costSaid = (
  { header, body }: NonNullable<ReturnType<typeof skillOf>>,
  words: Speech,
): string =>
  words.fill(
    "skillCostSaid",
    numbered(words, tokensIn(header.description)),
    numbered(words, tokensIn(body)),
  );

export function faultSaid(fault: Fault, words: Speech): string {
  switch (fault.kind) {
    case "folder":
      return words.fill("skillHeadFolder", fault.folder);
    case "long":
      return words.fill("skillCheckLong", numbered(words, fault.many));
    case "body":
      return words.fill("skillCheckBody", numbered(words, fault.many));
    case "never-chosen":
      return words.t("skillCheckNeverChosen");
  }
}
