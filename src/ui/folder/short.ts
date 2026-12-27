import type { ShortAnswer, SkillShort } from "tisty-api";
import { each, made, place, say } from "../../../sdk/draw.ts";
import { button } from "../parts.ts";
import type { FolderNow, FolderWith } from "./actions.ts";
import type { Drawn } from "./dialogs.ts";

// As many as Tisty settles at once: the ones left are said again after.
const MOST_AT_ONCE = 200;

/** The skills for all that some assistant does not get, with a way to give one or all of them, or to leave them so. */
function falling({ act }: FolderWith) {
  let ids: readonly string[] = [];
  const answer = (said: ShortAnswer) => () => act.resolveShort(ids, said);
  const why = made("p");
  const rows = each(
    ({ id }: SkillShort) => id,
    ({ id }) => {
      const open = button("link", () => act.openDoc(id));
      const readers = made("small");
      const give = button("action", () => act.giveAll(id));
      const one = made("li");
      return ({ name, readers: all }: SkillShort, { rights, busy, words }: FolderNow) => {
        say(readers, all.length > 0 ? words.fill("skillsShortReads", all.join(", ")) : "");
        place(one, [
          open.draw({ label: name }),
          readers,
          rights.write
            ? give.draw({ label: words.t("skillGiveAll"), disabled: busy })
            : null,
        ]);
        return one;
      };
    },
  );
  const list = made("ul");
  const said = made("p");
  const leave = made("button", { type: "button", onclick: answer("leave") });
  const give = made("button", { type: "button", className: "main", onclick: answer("give") });
  const foot = made("div", { className: "actions" }, leave, give);
  return (now: FolderNow): readonly (HTMLElement | null)[] => {
    const { read, rights, busy, words } = now;
    ids = read.short.slice(0, MOST_AT_ONCE).map(({ id }) => id);
    say(why, words.t("skillsShortWhy"));
    say(said, words.t("skillsShortLeaveSaid"));
    say(leave, words.t("skillsShortLeave"));
    say(give, words.t("skillsShortGive"));
    for (const one of [leave, give]) one.disabled = busy;
    place(list, rows(read.short, now));
    return [why, list, ...(rights.write ? [said, foot] : [])];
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
