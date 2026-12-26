import type { AgentLine } from "tisty-api";
import { made, place, say } from "../../sdk/draw.ts";
import { readOnly } from "./parts.ts";

const MARK = { same: " ", tisty: "−", file: "+" } as const;

/** The lines of a file against what Tisty has of it, or on their own when there is nothing to tell them against. */
export function compared() {
  const gone = made("span", { className: "tisty" });
  const came = made("span");
  const sides = made("div");
  const all = made("pre", { className: "scroller" });
  const one = made("div", { className: "lines" }, sides, all);
  return (lines: readonly AgentLine[], inTisty: string | null, inFile: string): HTMLElement => {
    say(gone, `${MARK.tisty} ${inTisty}`);
    say(came, inTisty === null ? inFile : `${MARK.file} ${inFile}`);
    came.className = inTisty === null ? "" : "file";
    place(sides, [inTisty === null ? null : gone, came]);
    readOnly(
      all,
      lines.map(({ side, text }) => made("span", { className: side }, MARK[side], " ", text)),
    );
    return one;
  };
}
