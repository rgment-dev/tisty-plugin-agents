import type { HookEvent } from "tisty-api";
import { made, place, say } from "../../sdk/draw.ts";
import type { Tried } from "../core/hook-sample.ts";
import type { Seat } from "../core/hook-seats.ts";
import type { Now, With } from "./actions.ts";
import { button } from "./parts.ts";
import { triedSaid } from "./saying/hooks.ts";

export function hookTry({ act, redraw }: With) {
  let script = "";
  let tried: Tried | null = null;
  const heard = (ended: Tried) => {
    tried = ended;
    redraw();
  };
  const run = button("action", () => act.tryHook(heard, script));
  const ended = made("p", { className: "about" });
  const error = made("pre", { className: "scroller" });
  const cut = made("p");
  const path = made("p");
  const told = made("div", { role: "status" });
  const one = made("div", { className: "try" });

  return (seat: Seat, event: HookEvent, { busy, words }: Now): HTMLElement => {
    ({ script } = seat);
    const { t, fill } = words;
    if (tried) {
      const { tookMs } = tried;
      const took = tookMs === null ? "" : ` · ${fill("agentHookTriedTook", String(tookMs))}`;
      say(ended, triedSaid(tried, event, seat.distro, words) + took);
      say(error, tried.error?.text ?? "");
      say(cut, t("agentHookTriedCut"));
      say(path, t("agentHookTriedPath"));
      place(told, [ended, tried.error?.text ? error : null, tried.error?.cut ? cut : null, path]);
    }
    place(one, [run.draw({ label: t("agentHookTry"), disabled: busy }), tried && told]);
    return one;
  };
}
