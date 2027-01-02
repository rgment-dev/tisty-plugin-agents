import type { AgentLine } from "tisty-api";
import { made, say } from "../../sdk/draw.ts";
import { readOnly } from "./parts.ts";

const MARK = { same: " ", tisty: "−", file: "+" } as const;

/** Two sides line by line, each under its name. */
export interface Sides {
  readonly lines: readonly AgentLine[];
  readonly inTisty: string;
  readonly inFile: string;
}

export function compared() {
  const gone = made("span", { className: "tisty" });
  const came = made("span", { className: "file" });
  const names = made("div", {}, gone, came);
  const all = made("pre", { className: "scroller" });
  const one = made("div", { className: "lines" }, names, all);
  return ({ lines, inTisty, inFile }: Sides): HTMLElement => {
    say(gone, `${MARK.tisty} ${inTisty}`);
    say(came, `${MARK.file} ${inFile}`);
    readOnly(
      all,
      lines.map(({ side, text }) => made("span", { className: side }, MARK[side], " ", text)),
    );
    return one;
  };
}
