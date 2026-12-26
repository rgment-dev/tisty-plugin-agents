import { made } from "../../sdk/draw.ts";
import { folderOf, type SkillHeader, skillNameFits } from "../core/skill-head.ts";
import type { Now, With } from "./actions.ts";
import { answers, field } from "./fields.ts";
import type { Fold } from "./folding.ts";
import { line } from "./parts.ts";

interface Asking {
  readonly from: SkillHeader;
  readonly folder: string;
  /** Whether it is written anew because it could not be read, and saving it as it is told here mends it. */
  readonly isMending: boolean;
}

/** Changes the name and what a skill is for, and nothing else its header says. */
export function headerAsk({ act, redraw }: With, fold: Fold<true>, { from, folder, isMending }: Asking) {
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
    const isSame =
      !isMending && now.name === from.name && now.description === from.description;
    said.textContent = t("skillHeadSaid");
    otherName.textContent = fill("skillHeadFolder", folderOf(read.doc));
    return form(
      {
        cancel: t("cancel"),
        save: t("skillHeadKeep"),
        maySave: !busy && isNamed && now.description !== "" && !isSame,
      },
      said,
      named(t("skillName"), t("skillNameHint"), now.name && !isNamed ? "red" : ""),
      now.name === folder ? null : otherName,
      told(t("skillAbout"), t("skillAboutHint")),
    );
  };
}
