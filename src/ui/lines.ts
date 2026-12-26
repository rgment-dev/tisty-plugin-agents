import type { AgentLine } from "tisty-api";
import { made, place, say } from "../../sdk/draw.ts";
import { readOnly } from "./parts.ts";

const MARK = { same: " ", tisty: "−", file: "+" } as const;

/** Two sides line by line, each under its name, or the words of one alone when there is nothing to tell them against. */
export type Sides =
  | {
      readonly lines: readonly AgentLine[];
      readonly inTisty: string;
      readonly inFile: string;
    }
  | { readonly lines: string; readonly inTisty?: never; readonly inFile: string };

export function compared() {
  const gone = made("span", { className: "tisty" });
  const came = made("span");
  const names = made("div");
  const all = made("pre", { className: "scroller" });
  const one = made("div", { className: "lines" }, names, all);
  return ({ lines, inTisty, inFile }: Sides): HTMLElement => {
    const isAlone = inTisty === undefined;
    const isOther = all.classList.contains("alone") !== isAlone;
    say(gone, `${MARK.tisty} ${inTisty}`);
    say(came, isAlone ? inFile : `${MARK.file} ${inFile}`);
    came.className = isAlone ? "" : "file";
    place(names, [isAlone ? null : gone, came]);
    all.classList.toggle("alone", isAlone);
    readOnly(
      all,
      typeof lines === "string"
        ? [lines]
        : lines.map(({ side, text }) => made("span", { className: side }, MARK[side], " ", text)),
    );
    if (isOther) all.scrollTop = 0;
    return one;
  };
}
