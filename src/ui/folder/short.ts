import { each, made, place, say } from "../../../sdk/draw.ts";
import type { ShortSkill } from "../../core/skill-copies.ts";
import { button, linked } from "../parts.ts";
import type { FolderNow, FolderWith } from "./actions.ts";
import type { Drawn } from "./dialogs.ts";

// The ones left are said again after.
const MOST_AT_ONCE = 200;

/** The skills for all that some assistant does not get, with a way to give one or all of them, or to leave them so. */
function falling({ act }: FolderWith) {
  let ids: readonly string[] = [];
  const why = made("p");
  const rows = each(
    ({ id }: ShortSkill) => id,
    ({ id }) => {
      const open = linked(() => act.openDoc(id));
      const readers = made("small");
      const give = button("action", () => act.giveShort([id]));
      const one = made("li");
      return ({ name, readers: all }: ShortSkill, { rights, busy, words }: FolderNow) => {
        say(readers, all.length > 0 ? words.fill("skillsShortReads", all.join(", ")) : "");
        place(one, [
          open(name, rights.open),
          readers,
          rights.organize
            ? give.draw({ label: words.t("skillGiveAll"), disabled: busy })
            : null,
        ]);
        return one;
      };
    },
  );
  const list = made("ul");
  const said = made("p");
  const leave = made("button", { type: "button", onclick: () => act.leaveShort(ids) });
  const give = made("button", { type: "button", className: "main", onclick: () => act.giveShort(ids) });
  const foot = made("div", { className: "actions" });
  return (now: FolderNow): readonly (HTMLElement | null)[] => {
    const { read, rights, busy, words } = now;
    ids = read.short.slice(0, MOST_AT_ONCE).map(({ id }) => id);
    say(why, words.t("skillsShortWhy"));
    say(said, words.t("skillsShortLeaveSaid"));
    say(leave, words.t("skillsShortLeave"));
    say(give, words.t("skillsShortGive"));
    for (const one of [leave, give]) one.disabled = busy;
    place(list, rows(read.short, now));
    place(foot, [rights.remember ? leave : null, rights.organize ? give : null]);
    const isChoice = rights.remember && rights.organize;
    return [why, list, isChoice ? said : null, rights.remember || rights.organize ? foot : null];
  };
}

export function shortSkills(tools: FolderWith) {
  const title = made("p", { className: "about" });
  const inside = falling(tools);
  const one = made("div", { className: "short ask" });
  return (now: FolderNow): HTMLElement | null => {
    if (now.read.short.length === 0) return null;
    say(title, now.words.t("skillsShortTitle"));
    place(one, [title, ...inside(now)]);
    return one;
  };
}

/** The same, in the window the sidebar opens. */
export function reviewShort(tools: FolderWith) {
  const inside = falling(tools);
  const one = made("div", { className: "short ask" });
  return (now: FolderNow): Drawn => {
    place(one, inside(now));
    return [now.words.t("skillsShortTitle"), [one]];
  };
}
