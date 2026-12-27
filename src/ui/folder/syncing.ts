import type { AgentFound } from "tisty-api";
import { each, made, place, say } from "../../../sdk/draw.ts";
import { stageOf } from "../../core/folder.ts";
import type { FolderNow, FolderWith } from "./actions.ts";
import { button, fact } from "../parts.ts";

/** Which assistants Tisty keeps the files of, with a way to pause each one or all. */
export function syncing({ act }: FolderWith) {
  const title = made("dt");
  const stop = button("link", () => act.setSync(false));
  const start = button("link", () => act.setSync(true));
  const whole = made("dd");
  const head = made("div", { className: "fact all" }, title, whole);
  const agents = each(
    ({ id, on }: AgentFound) => `${id}:${on}`,
    ({ id, on }) => {
      const row = fact();
      const turn = button("link", () => act.setSync(!on, id));
      return ({ name }: AgentFound, { rights, busy, words }: FolderNow) =>
        row(
          { label: name, value: words.t(on ? "agentsKeptUp" : "agentPaused") },
          rights.write
            ? turn.draw({
                label: words.fill(on ? "agentPause" : "agentResume", name),
                disabled: busy,
              })
            : null,
        );
    },
  );
  const one = made("dl");
  return (now: FolderNow): HTMLElement | null => {
    const { read, rights, busy, words } = now;
    const { t } = words;
    const stage = stageOf(read.state);
    if (stage === "unbrought") return null;
    const isOn = stage === "syncs";
    say(title, t(isOn ? "agentsSyncTitle" : "agentsNotSynced"));
    place(whole, [
      rights.write
        ? isOn
          ? stop.draw({ label: t("agentsUnsync"), disabled: busy })
          : start.draw({ label: t("agentsSync"), disabled: busy })
        : null,
    ]);
    place(one, [head, ...(isOn ? agents(read.state.agents, now) : [])]);
    return one;
  };
}
