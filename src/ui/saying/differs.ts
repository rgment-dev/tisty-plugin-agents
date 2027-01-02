import type { Differing } from "../../core/card.ts";
import type { Speech } from "../../words/index.ts";

/** What the lines alone do not tell of how two things differ. */
export function differsSaid({ lines, cut, endings, veiled }: Differing, { t }: Speech): string[] {
  const isSame = !cut && lines.length > 0 && lines.every((one) => one.side === "same");
  return [
    ...(cut ? [t("agentDiffCut")] : []),
    ...(isSame && veiled > 0 ? [t("agentOnlyVeiled")] : []),
    ...(isSame && endings ? [t("agentOnlyEndings")] : []),
  ];
}
