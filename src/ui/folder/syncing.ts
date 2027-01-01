import { each, made, place, say } from "../../../sdk/draw.ts";
import { type Kept, keptOf, lacksAny, stageOf, waitedIn } from "../../core/folder.ts";
import type { Assistant } from "../../core/stance.ts";
import type { Word } from "../../words/index.ts";
import type { FolderNow, FolderWith } from "./actions.ts";
import { button, fact } from "../parts.ts";

const KEPT: Record<Exclude<Kept, "unknown">, Word> = {
  paused: "agentPaused",
  outside: "agentOutside",
  waits: "agentsAwaitYou",
  kept: "agentsKeptUp",
};

/** Which assistants Tisty keeps the files of, with a way to pause each one or all. */
export function syncing({ act }: FolderWith) {
  const title = made("dt");
  const stop = button("link", () => act.setSync(false));
  const start = button("link", () => act.setSync(true));
  const whole = made("dd");
  const head = made("div", { className: "fact all" }, title, whole);
  const agents = each(
    ({ id, on }: Assistant) => `${id}:${on}`,
    ({ id, on }) => {
      const row = fact();
      const turn = button("link", () => act.setSync(!on, id));
      return (agent: Assistant, { read, rights, busy, words }: FolderNow) => {
        const { name } = agent;
        const kept = keptOf(agent, waitedIn(read));
        return row(
          {
            label: name,
            value: kept === "unknown" ? "" : words.t(KEPT[kept]),
            tone: kept === "outside" || kept === "waits" ? "amber" : undefined,
          },
          rights.write
            ? turn.draw({
                label: words.fill(on ? "agentPause" : "agentResume", name),
                disabled: busy,
              })
            : null,
        );
      };
    },
  );
  const add = button("link", () => act.addAssistant());
  const more = made("div", { className: "fact" });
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
    const adds = isOn && rights.write && lacksAny(read.places);
    if (adds) place(more, [made("dt"), made("dd", {}, add.draw({ label: t("agentsAddAnother"), disabled: busy }))]);
    place(one, [head, ...(isOn ? agents(read.state.agents, now) : []), adds ? more : null]);
    return one;
  };
}
