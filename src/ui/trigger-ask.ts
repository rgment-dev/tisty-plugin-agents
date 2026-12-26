import { sameTrigger, settled, type Trigger, triggerFits } from "../core/trigger.ts";
import type { Now, With } from "./actions.ts";
import { answers, triggerFields } from "./fields.ts";
import type { Fold } from "./folding.ts";
import { line } from "./parts.ts";

/** Changes when a hook runs, apart from its script. */
export function triggerAsk({ act, redraw }: With, fold: Fold<true>, from: Trigger) {
  const fields = triggerFields(redraw);
  fields.start(from);
  const save = async () => {
    if (fields.picked && (await act.setTrigger(settled(fields.picked)))) fold.close();
  };
  const said = line("");
  const form = answers(() => fold.close(), () => void save());
  return ({ read, busy, words }: Now): HTMLElement => {
    const { t } = words;
    const { picked } = fields;
    said.textContent = t("agentHookWhenRunsSaid");
    return form(
      {
        cancel: t("cancel"),
        save: t("agentHookWhenRunsKeep"),
        mayCancel: true,
        maySave:
          !busy && picked !== null && triggerFits(picked) && !sameTrigger(settled(picked), from),
      },
      said,
      ...fields.draw(read.hookAgents ?? [], words),
    );
  };
}
