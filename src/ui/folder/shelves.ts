import type { AgentKind } from "tisty-api";
import { each, made, place, say } from "../../../sdk/draw.ts";
import { GLOBAL, type Paper, type Shelf, shelvesOf } from "../../core/folder.ts";
import { stamped } from "../../words/format.ts";
import type { FolderNow, FolderWith } from "./actions.ts";
import { glyph, type Icon } from "../icons.ts";
import { button } from "../parts.ts";

const AT_A_GLANCE = 12;

const ICON: Record<AgentKind, Icon> = {
  rule: "rules",
  skill: "wand",
  hook: "hook",
  memory: "brain",
};

/** A document by its name, under the icon of what it is. */
export function paperRow(open: (id: string) => void) {
  return ({ id, kind }: Pick<Paper, "id" | "kind">) => {
    const label = made("span", { className: "named" });
    const within = made("small");
    const when = made("time");
    const link = made("button", { type: "button", onclick: () => open(id) });
    const plain = made("div");
    const said = [glyph(kind ? ICON[kind] : "page", 14), label, within, when];
    const one = made("li");
    return (now: Paper, { rights, words }: FolderNow): HTMLElement => {
      const row = rights.open ? link : plain;
      place(row, said);
      place(one, [row]);
      say(label, now.label || words.t("untitledDoc"));
      say(within, now.within && words.fill("agentsInFolder", now.within));
      say(when, now.changedAt ? stamped(words, now.changedAt) : "");
      return one;
    };
  };
}

function shelf({ act, redraw }: FolderWith) {
  let isWhole = false;
  const title = made("h2");
  const awaits = made("small");
  const bring = button("link", () => act.openImport());
  const head = made("div", { className: "shelf-head" });
  const papers = each(
    ({ id, kind }: Paper) => `${id}:${kind}`,
    paperRow((id) => act.openDoc(id)),
  );
  const list = made("ul", { className: "papers" });
  const more = button("link", () => {
    isWhole = !isWhole;
    redraw();
  });
  const one = made("section", { className: "shelf" });
  return (now: Shelf, all: FolderNow): HTMLElement => {
    const { words, rights } = all;
    const { t, fill } = words;
    const isLong = now.papers.length > AT_A_GLANCE;
    const shown = isLong && !isWhole ? now.papers.slice(0, AT_A_GLANCE) : now.papers;
    say(title, now.name === GLOBAL ? t("agentHookEverywhere") : now.name);
    say(awaits, now.awaitsMemory ? t("folderMemoryWaiting") : "");
    place(head, [
      now.name ? title : null,
      now.awaitsMemory ? awaits : null,
      now.awaitsMemory && rights.bring ? bring.draw({ label: t("agentsMoreTitle") }) : null,
    ]);
    place(list, papers(shown, all));
    place(one, [
      head.childElementCount > 0 ? head : null,
      shown.length > 0 ? list : null,
      isLong
        ? more.draw({
            label: isWhole
              ? t("agentsShowFewer")
              : fill("moreHere", String(now.papers.length - AT_A_GLANCE)),
            expanded: isWhole,
          })
        : null,
    ]);
    return one;
  };
}

/** All the folder holds, a shelf for each folder right under it. */
export function shelves(tools: FolderWith) {
  const drawn = each(
    ({ id }: Shelf) => id,
    () => shelf(tools),
  );
  return (now: FolderNow): readonly HTMLElement[] => drawn(shelvesOf(now.read), now);
}
