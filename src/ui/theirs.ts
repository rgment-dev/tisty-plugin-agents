import type { AgentPlace } from "tisty-api";
import { made, place, say } from "../../sdk/draw.ts";
import type { Now, With } from "./actions.ts";
import { button } from "./parts.ts";
import { fileSaid } from "./saying/places.ts";

/** A skill the assistant already had where one of Tisty's would go, and which of them stays. */
export function theirs({ act }: With) {
  let path = "";
  const said = made("p");
  const unit = made("code");
  const at = made("p", {}, unit);
  const keep = button("action", () => void act.keepTheirs(path), "done");
  const write = button("action", () => void act.writeTisty(path), "pencil");
  const buttons = made("div", { className: "actions" });
  const one = made("div", { className: "warning" }, said, at);
  return (now: AgentPlace, { read, rights, busy, words }: Now): HTMLElement => {
    const { fill, t } = words;
    const isKept = now.theirs?.kept === true;
    path = now.path;
    say(said, fill(isKept ? "agentTheirsKept" : "agentTheirsAsks", now.name));
    say(unit, fileSaid(now.theirs?.unit ?? ""));
    place(buttons, [
      isKept ? null : keep.draw({ label: fill("agentTheirsKeep", now.name), disabled: busy }),
      isKept || read.waits.has(path) ? write.draw({ label: t("agentTheirsWrite"), disabled: busy }) : null,
    ]);
    place(one, [said, at, rights.choose ? buttons : null]);
    return one;
  };
}
