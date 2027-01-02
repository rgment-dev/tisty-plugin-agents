import { each, made, place, say } from "../../../sdk/draw.ts";
import { assistantNamed } from "../../core/assistants.ts";
import { type Offered, spotsIn, unreadIn } from "../../core/spots.ts";
import type { Speech } from "../../words/index.ts";
import { answers } from "../fields.ts";
import { button } from "../parts.ts";
import type { FolderNow, FolderWith, NotIn } from "./actions.ts";
import type { Drawn } from "./dialogs.ts";

const KINDS = { rule: "agentRule", memory: "agentMemory" } as const;

const kindOf = ({ kind, files }: Offered, { t, perCount }: Speech): string =>
  kind === "skill"
    ? perCount("agentsSkillFiles", files.length, { name: t("agentSkill") })
    : t(KINDS[kind]);

interface Group {
  readonly level: string;
  readonly all: readonly Offered[];
}

const grouped = (offered: readonly Offered[]): readonly Group[] =>
  [...new Set(offered.map(({ level }) => level))].map((level) => ({
    level,
    all: offered.filter((one) => one.level === level),
  }));

/** The files of the assistants that are no document yet, for the person to pick the ones to bring. */
export function bringing({ act, redraw }: FolderWith, picksAll: boolean) {
  const picked = new Set<string>();
  let chosen: readonly Offered[] = [];
  let isFirst = true;
  const rowsOf = () =>
    each(
      ({ key }: Offered) => key,
      ({ key }) => {
        const flip = () => {
          if (box.checked) picked.add(key);
          else picked.delete(key);
          redraw();
        };
        const box = made("input", { type: "checkbox", onchange: flip });
        const [name, kind] = [made("span"), made("small")];
        const one = made("label", {}, box, name, kind);
        return (now: Offered, words: Speech): HTMLElement => {
          box.checked = picked.has(key);
          say(name, now.name);
          say(kind, kindOf(now, words));
          return one;
        };
      },
    );
  const groups = each(
    ({ level }: Group) => level,
    ({ level }) => {
      const rows = rowsOf();
      const legend = made("legend", {}, assistantNamed(level));
      const one = made("fieldset", { className: "checks files" });
      return ({ all }: Group, words: Speech): HTMLElement => {
        place(one, [legend, ...rows(all, words)]);
        return one;
      };
    },
  );
  const stayed = each(
    ({ name }: NotIn) => name,
    ({ name }) => {
      const why = made("span");
      const one = made("li", {}, made("code", {}, name), why);
      return ({ why: told }: NotIn): HTMLElement => {
        say(why, told);
        return one;
      };
    },
  );
  const [lead, refused] = [made("p"), made("p")];
  const list = made("ul", { className: "stayed" });
  const more = button("link", () => act.letRead());
  const form = answers(() => act.ask(null), () => act.bring(chosen));
  return ({ read, isLooked, left, busy, words }: FolderNow): Drawn => {
    const { t } = words;
    const offered = isLooked ? (read.offered ?? []) : [];
    if (isLooked && isFirst) {
      isFirst = false;
      if (picksAll) for (const { key, kind } of offered) if (kind !== "memory") picked.add(key);
    }
    chosen = offered.filter(({ key }) => picked.has(key));
    const isEmpty = isLooked && read.offered?.length === 0 && spotsIn(read.places).length > 0;
    say(lead, isEmpty ? t("agentsMoreNone") : t("agentsMoreLead"));
    say(refused, t("agentsRefused"));
    place(list, stayed(left));
    const inside = [
      isEmpty || offered.length > 0 ? lead : null,
      ...groups(grouped(offered), words),
      unreadIn(read.places).length > 0 ? more.draw({ label: t("agentsLookIn"), disabled: busy }) : null,
      left.length > 0 ? refused : null,
      left.length > 0 ? list : null,
    ];
    const now = { cancel: t("cancel"), save: t("agentsBring"), maySave: !busy && chosen.length > 0 };
    return [t("agentsMoreTitle"), [form(now, ...inside)]];
  };
}
