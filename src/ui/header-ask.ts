import { made } from "../../sdk/draw.ts";
import { folderOf, type SkillHeader, skillNameFits } from "../core/skill-head.ts";
import type { Now, With } from "./actions.ts";
import { answers, field } from "./fields.ts";
import type { Fold } from "./folding.ts";
import { line } from "./parts.ts";

/** Changes the name and what a skill is for, and nothing else its header says. */
export function headerAsk({ act, redraw }: With, fold: Fold<true>, from: SkillHeader, folder: string) {
  const name = made("input", { type: "text", value: from.name || folder, spellcheck: false });
  const about = made("textarea", { rows: 3, value: from.description });
  name.oninput = () => {
    name.value = name.value.toLowerCase();
    redraw();
  };
  about.oninput = redraw;
  const asked = (): SkillHeader => ({ name: name.value, description: about.value.trim() });
  const save = async () => {
    if (await act.setHeader(asked())) fold.close();
  };
  const said = line("");
  const otherName = line("", "amber");
  const [named, told] = [field(name), field(about)];
  const form = answers(() => fold.close(), () => void save());
  return ({ read, busy, words }: Now): HTMLElement => {
    const { t, fill } = words;
    const now = asked();
    const isNamed = skillNameFits(now.name);
    const isSame = now.name === from.name && now.description === from.description;
    said.textContent = t("skillHeadSaid");
    otherName.textContent = fill("skillHeadFolder", folderOf(read.doc));
    return form(
      {
        cancel: t("cancel"),
        save: t("skillHeadKeep"),
        mayCancel: true,
        maySave: !busy && isNamed && now.description !== "" && !isSame,
      },
      said,
      named(t("skillName"), t("skillNameHint"), now.name && !isNamed ? "red" : ""),
      now.name === folder ? null : otherName,
      told(t("skillAbout"), t("skillAboutHint")),
    );
  };
}
