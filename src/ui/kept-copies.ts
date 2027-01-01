import type { VersionCard } from "tisty-api";
import { each, made, place, say } from "../../sdk/draw.ts";
import type { Speech } from "../words/index.ts";
import { stamped } from "../words/format.ts";
import { weigh } from "../words/weigh.ts";
import type { Now, With } from "./actions.ts";
import { button } from "./parts.ts";

interface Shown {
  readonly copy: VersionCard;
  /** Which of them it is, counted from the first that was kept. */
  readonly number: number;
}

const copySaid = ({ copy: { first, bytes, at }, number }: Shown, words: Speech): string => {
  const { t, fill } = words;
  const numbered = first ? [] : [fill("agentCopyNumber", String(number))];
  return [
    ...(first ? [t("agentCopyFirst")] : []),
    ...(at ? [stamped(words, at)] : numbered),
    weigh(bytes, words),
    ...(first ? [t("agentCopyStays")] : []),
  ].join(" · ");
};

function row({ copy: { of } }: Shown, { act, redraw }: With) {
  let text: string | null = null;
  const see = button("link", async () => {
    text = text === null ? await act.copyOf(of) : null;
    redraw();
  });
  const back = button("link", () => void act.putBack(of));
  const about = made("span");
  const top = made("div");
  const whole = made("pre", { className: "scroller" });
  const one = made("li");
  return (now: Shown, { read, rights, busy, words }: Now): HTMLElement => {
    const returns = rights.goBack && read.doc.kind !== "memory";
    say(about, copySaid(now, words));
    say(whole, text ?? "");
    place(top, [
      about,
      see.draw({ label: words.t("agentSee"), expanded: text !== null }),
      returns ? back.draw({ label: words.t("agentCopyBack"), disabled: busy }) : null,
    ]);
    place(one, [top, text === null ? null : whole]);
    return one;
  };
}

/** The copies of a file on this computer, the newest first. */
export function keptCopies(tools: With) {
  const list = made("ul", { className: "kept" });
  const rows = each(
    ({ copy }: Shown) => JSON.stringify(copy.of),
    (one) => row(one, tools),
  );
  return (copies: readonly VersionCard[], now: Now): HTMLElement => {
    const all = copies.map((copy, at) => ({ copy, number: copies.length - at }));
    place(list, rows(all, now));
    return list;
  };
}
