import { made, place, say } from "../../sdk/draw.ts";
import { folderOf, headOf, lacksOf, type SkillHeader } from "../core/skill-head.ts";
import type { Speech } from "../words/index.ts";
import { mayEdit, type Now, type With } from "./actions.ts";
import { asked } from "./fields.ts";
import { headerAsk } from "./header-ask.ts";
import { button } from "./parts.ts";

type Head = NonNullable<ReturnType<typeof headOf>>;

function saidOf(head: Head, { t, fill }: Speech): string {
  if (head.trouble === "unread") return t("skillHeadUnread");
  if (head.trouble === "unclosed") return t("skillHeadUnclosed");
  return fill("agentSkillLacks", lacksOf(head).join(", "));
}

/** A skill no assistant can find by its header, and the way to mend it. */
export function repair(tools: With) {
  const said = made("p");
  const mend = button("action", () => (fold.open ? fold.close() : fold.show(true)), "pencil");
  const fold = tools.fold<true>(mend.one);
  const ask = asked((from: SkillHeader, { read }) =>
    headerAsk(tools, fold, { from, folder: folderOf(read.doc), isMending: true }),
  );
  const one = made("div", { className: "warning" });
  return (now: Now): HTMLElement | null => {
    const { read, words } = now;
    const head = headOf(read.doc, read.body);
    if (!head?.trouble) return null;
    const isMine = mayEdit(now);
    const isOpen = isMine && fold.open !== null;
    say(said, saidOf(head, words));
    place(one, [
      said,
      isMine ? mend.draw({ label: words.t("skillHeadRepair"), expanded: isOpen }) : null,
      ask(isOpen ? head.header : null, now),
    ]);
    return one;
  };
}
