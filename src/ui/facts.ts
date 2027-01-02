import type { AgentWhom, VersionCard } from "tisty-api";
import { each, made, name, place, say } from "../../sdk/draw.ts";
import type { CardFile } from "../core/card-files.ts";
import type { Carried } from "../core/carried.ts";
import { readersOf, whomOf, wroteOf } from "../core/places.ts";
import { folderOf, type SkillHeader, skillOf } from "../core/skill-head.ts";
import { isFronted, isNotAllowed, type Pausable, pausable, standOf } from "../core/standing.ts";
import { NEW_TRIGGER, settled, type Trigger, triggerIn } from "../core/trigger.ts";
import { stamped } from "../words/format.ts";
import type { Word } from "../words/index.ts";
import { mayEdit, type Now, type With } from "./actions.ts";
import { figuresDenied } from "./allowing.ts";
import { asked } from "./fields.ts";
import { headerAsk } from "./header-ask.ts";
import { hookFacts } from "./hook-facts.ts";
import { glyph, type Icon } from "./icons.ts";
import { keptCopies } from "./kept-copies.ts";
import { button, chips, fact, readOnly, sometimes } from "./parts.ts";
import { frontedPill, pill, stateOf } from "./pill.ts";
import { copiesSaid, formatOf, forWhom, noteOf, sizeOf, syncsOf } from "./saying/facts.ts";
import { triggerSaid } from "./saying/hooks.ts";
import { fileSaid } from "./saying/places.ts";
import { costSaid, unseenSaid, usesSaid } from "./saying/skills.ts";
import { triggerAsk } from "./trigger-ask.ts";
import { whomAsk } from "./whom-ask.ts";

const MENU_BELOW = 4;

/** A button with only its icon, named for whoever does not see it. */
function small(icon: Icon, onclick: (one: HTMLButtonElement) => void) {
  const one = made("button", { type: "button", className: "small" }, glyph(icon, 13));
  one.onclick = () => onclick(one);
  return (label: string): HTMLButtonElement => {
    name(one, label);
    return one;
  };
}

/** The «See» beside how many copies there are of a file, and the copies once it is pressed. */
function seen(path: string, tools: With) {
  const see = button("link", () => (fold.open ? fold.close() : fold.show(true)));
  const fold = tools.fold<true>(see.one);
  const copies = sometimes<[readonly VersionCard[], Now], HTMLElement>(() => {
    const draw = keptCopies(tools);
    return ([kept, now]) => draw(kept, now);
  });
  return (isLabelled: boolean, now: Now) => {
    const { read, rights, words } = now;
    const found = read.copies.get(path);
    const kept = found === undefined ? [] : found;
    const isOffered = kept !== null && kept.length > 0;
    return {
      said: copiesSaid(kept, rights.copies, isLabelled, words),
      see: isOffered
        ? see.draw({ label: words.t("agentSee"), expanded: fold.open !== null })
        : null,
      copies: copies(fold.open && kept && [kept, now]),
    };
  };
}

function folder({ path }: CardFile, tools: With) {
  const { act } = tools;
  const at = made("code", { title: fileSaid(path) });
  const stands = pill();
  const copyPath = small("copy", () => act.copyPath(path));
  const more = small("more", (one) => {
    const { left, bottom } = one.getBoundingClientRect();
    act.openMenu(path, left, bottom + MENU_BELOW);
  });
  more("").ariaHasPopup = "menu";
  const head = made("dt");
  const readers = made("div", { className: "chips" });
  const said = made("span");
  const told = made("p");
  const body = made("dd");
  const one = made("div", { className: "folder" }, head, body);
  const copies = seen(path, tools);

  return (now: CardFile, all: Now): HTMLElement => {
    const { read, rights, words } = all;
    const { doc } = read;
    const kept = copies(false, all);
    say(at, fileSaid(now.folder));
    place(head, [
      at,
      stands(isFronted(now, doc) ? frontedPill(words) : stateOf(standOf(now), words)),
      rights.copy ? copyPath(words.t("agentCopyPath")) : null,
      read.isOff || isNotAllowed(now) ? null : more(words.t("agentCopyMore")),
    ]);
    readOnly(readers, chips(now.readers.length > 0 ? now.readers : [now.name]));
    const facts = [
      now.readers.length > 1 && words.t("agentTogether"),
      sizeOf(doc, now, words)?.value,
      kept.said,
    ];
    say(said, facts.filter(Boolean).join(" · ") + (kept.see ? " · " : ""));
    place(told, [said, kept.see]);
    place(body, [readers, told, kept.copies]);
    return one;
  };
}

function file({ path }: CardFile, tools: With) {
  const { act } = tools;
  const [atLabel, copiesLabel] = [made("dt"), made("dt")];
  const at = made("code", { title: fileSaid(path) }, fileSaid(path));
  const copyPath = small("copy", () => act.copyPath(path));
  const row = made("span", { className: "path" });
  const note = made("small");
  const where = made("dd");
  const said = made("span");
  const many = made("dd");
  const size = fact();
  const listLabel = made("dt", { className: "unseen" });
  const list = made("dd");
  const listed = made("div", {}, listLabel, list);
  const atRow = made("div", { className: "fact running" }, atLabel, where);
  const copiesRow = made("div", { className: "fact running" }, copiesLabel, many);
  const copies = seen(path, tools);

  return (now: CardFile, all: Now): readonly (HTMLElement | null)[] => {
    const { read, rights, words } = all;
    const { doc } = read;
    const isOnly = read.files.length === 1;
    const named = (alone: Word, one: Word) => (isOnly ? words.t(alone) : words.fill(one, now.name));
    const about = noteOf(doc, now, words);
    const weight = sizeOf(doc, now, words);
    const kept = copies(true, all);
    say(atLabel, named("agentFileAt", "agentFileAtFor"));
    place(row, [at, rights.copy ? copyPath(words.t("agentCopyPath")) : null]);
    say(note, about ?? "");
    place(where, [row, about ? note : null]);
    say(copiesLabel, named("agentFileBackups", "agentFileBackupsFor"));
    say(said, kept.said + (kept.see ? " · " : ""));
    place(many, [said, kept.see]);
    say(listLabel, words.t("agentFileBackups"));
    place(list, [kept.copies]);
    return [
      atRow,
      weight && size({ label: named("agentFileSize", "agentFileSizeFor"), ...weight }),
      copiesRow,
      kept.copies && listed,
    ];
  };
}

function skillRows(tools: With) {
  const whom = fact();
  const change = button("link", () => (fold.open ? fold.close() : fold.show(from)));
  const giveAll = button("link", () => fold.show("global"));
  const fold = tools.fold<AgentWhom>(change.one, tools.act.choose);
  let from: AgentWhom = "global";
  const ask = sometimes<[AgentWhom, Now], HTMLElement>(() => {
    const draw = whomAsk(tools, fold);
    return ([picked, now]) => draw(picked, now);
  });
  const [missed, unasked, absent] = [fact(), fact(), fact()];
  const settings = button("link", () => tools.act.openSettings());
  const folders = each(
    ({ path }: CardFile) => path,
    (one) => folder(one, tools),
  );
  return (now: Now): readonly (HTMLElement | null)[] => {
    const { read, rights, busy, words } = now;
    const { doc } = read;
    from = whomOf(doc.level);
    const isMovable = rights.organize && read.here !== "other-computer";
    const picked = isMovable ? fold.open : null;
    const listed = (
      draw: typeof missed,
      word: Word,
      names: readonly string[],
      { tone, more = null }: { tone?: "amber"; more?: Element | null } = {},
    ) =>
      names.length > 0
        ? draw({ label: words.t(word), value: names.join(", "), tone }, more)
        : null;
    return [
      whom(
        { label: words.t("agentForWhom"), value: forWhom(doc, words), opened: picked !== null },
        isMovable
          ? change.draw({ label: words.t("skillChangeWhom"), expanded: picked !== null })
          : null,
        isMovable && from !== "global" && picked === null
          ? giveAll.draw({ label: words.t("skillGiveAll"), disabled: busy })
          : null,
      ),
      ask(picked && [picked, now]),
      listed(missed, "agentMissed", read.reach.missed, { tone: "amber" }),
      listed(unasked, "agentUnasked", read.reach.unasked, {
        more: rights.open ? settings.draw({ label: words.t("agentUnaskedGo") }) : null,
      }),
      listed(absent, "agentAbsent", read.reach.absent),
      ...folders(read.files, now),
    ];
  };
}

function skillFoot({ act }: With) {
  const [here, use, cost] = [fact(), fact(), fact()];
  const leave = button("link", () => void act.takeOutHere());
  const unseen = made("span", { className: "unread" });
  return (now: Now): readonly (HTMLElement | null)[] => {
    const { read, rights, busy, words } = now;
    const { doc, body, use: told } = read;
    const skill = read.here === "other-computer" ? null : skillOf(doc, body);
    const used = skill ? told : undefined;
    const without = used && unseenSaid(used, words);
    const denied = skill ? figuresDenied(now) : null;
    say(unseen, without ?? "");
    return [
      read.here === "applied" && rights.write
        ? here(
            { label: words.t("agentHookSeatHere"), value: words.t("agentSkillApplied") },
            leave.draw({ label: words.t("agentSkillLeave"), disabled: busy }),
          )
        : null,
      used
        ? use(
            { label: words.t("skillUseLabel"), value: usesSaid(used, words) },
            without ? unseen : null,
          )
        : denied
          ? use({ label: words.t("skillUseLabel"), value: denied })
          : null,
      skill ? cost({ label: words.t("skillCostLabel"), value: costSaid(skill, words) }) : null,
    ];
  };
}

function fileRows(tools: With) {
  const [missed, readers] = [fact(), fact()];
  const files = each(
    ({ path }: CardFile) => path,
    (one) => file(one, tools),
  );
  return (now: Now): readonly (HTMLElement | null)[] => {
    const { doc, files: all, reach } = now.read;
    const { t } = now.words;
    const nobody = t("agentFileNobody");
    return [
      reach.missed.length > 0
        ? missed({ label: t("agentMissed"), value: reach.missed.join(", "), tone: "amber" })
        : null,
      doc.kind === "hook" || doc.kind === "memory"
        ? null
        : readers({
            label: t("agentFileReads"),
            value: readersOf(all).join(", ") || nobody,
          }),
      ...files(all, now).flat(),
    ];
  };
}

/** The header of a skill, with a way to change it. One that cannot be read is told below, with the way to mend it. */
function headerRow(tools: With) {
  const row = fact();
  const change = button("link", () => (fold.open ? fold.close() : fold.show(true)));
  const fold = tools.fold<true>(change.one);
  const ask = asked((from: SkillHeader, { read }) =>
    headerAsk(tools, fold, { from, folder: folderOf(read.doc), isMending: false }),
  );
  return (now: Now): readonly (HTMLElement | null)[] => {
    const { read, words } = now;
    const skill = skillOf(read.doc, read.body);
    if (!skill) return [];
    const isMine = mayEdit(now);
    const isOpen = isMine && fold.open !== null;
    return [
      row(
        { label: words.t("skillHead"), value: skill.header.name, opened: isOpen },
        isMine ? change.draw({ label: words.t("skillHeadChange"), expanded: isOpen }) : null,
      ),
      ask(isOpen ? skill.header : null, now),
    ];
  };
}

/** When a hook runs, with a way to change it: its script is edited apart. */
function triggerRow(tools: With) {
  const row = fact();
  const change = button("link", () => (fold.open ? fold.close() : fold.show(true)));
  const fold = tools.fold<true>(change.one);
  const ask = asked((from: Trigger) => triggerAsk(tools, fold, from));
  return (now: Now): readonly (HTMLElement | null)[] => {
    const { read, words } = now;
    if (read.doc.kind !== "hook") return [];
    const trigger = triggerIn(read.fields);
    const isMine = mayEdit(now);
    const isOpen = isMine && fold.open !== null;
    return [
      row(
        { label: words.t("agentHookRuns"), value: trigger ? triggerSaid(trigger, words) : words.t("agentHookNoTrigger"), opened: isOpen },
        isMine ? change.draw({ label: words.t("agentHookRunsChange"), expanded: isOpen }) : null,
      ),
      ask(isOpen ? settled(trigger ?? NEW_TRIGGER) : null, now),
    ];
  };
}

/** Whether it goes on by itself, with a way to stop or resume the files of each assistant. */
function syncsRow({ act }: With) {
  const row = fact();
  const turns = each(
    ({ agent, isOff }: Pausable) => `${agent}:${isOff}`,
    ({ agent, isOff }) => {
      const turn = button("link", () => void act.setSync(isOff, agent));
      return ({ name }: Pausable, { busy, words }: Now) =>
        turn.draw({
          label: words.fill(isOff ? "agentResume" : "agentPause", name),
          disabled: busy,
        });
    },
  );
  return (now: Now): HTMLElement => {
    const { read, rights, words } = now;
    const mine = rights.spread && !read.isOff ? pausable(read.doc, read.files) : [];
    return row(
      { label: words.t("agentFileSyncs"), value: syncsOf(read, words) },
      ...turns(mine, now),
    );
  };
}

/** All that is said of the document; `goesOn` when Tisty's own rows lie right above, in the same box. */
export function facts(tools: With) {
  const one = made("dl");
  const [asSkill, afterSkill, asFiles] = [skillRows(tools), skillFoot(tools), fileRows(tools)];
  const asHook = hookFacts(tools);
  const [asHeader, asTrigger] = [headerRow(tools), triggerRow(tools)];
  const [format, wrote, syncs] = [fact(), fact(), syncsRow(tools)];
  const own = each(
    ({ name }: Carried["own"]["fields"][number]) => name,
    () => {
      const draw = fact();
      return ({ name: label, value }) => draw({ label, value, small: true });
    },
  );
  const raw = made("pre");

  return (now: Now, goesOn: boolean): HTMLElement => {
    const { read, words } = now;
    const { doc, body } = read;
    const isSkill = doc.kind === "skill";
    const isHook = doc.kind === "hook";
    const wroteAt = wroteOf(read.files);
    one.ariaLabel = words.t("agentFileTitle");
    one.className = goesOn ? "goes-on" : "";
    say(raw, doc.own.raw ?? "");
    place(one, [
      ...asHeader(now),
      ...asTrigger(now),
      ...(isSkill ? asSkill(now) : asFiles(now)),
      format({ label: words.t("agentFileFormat"), value: formatOf(doc, body, words) }),
      wroteAt ? wrote({ label: words.t("agentFileWrote"), value: stamped(words, wroteAt) }) : null,
      isHook ? null : syncs(now),
      ...own(doc.own.fields),
      doc.own.raw === null ? null : raw,
      ...(isSkill ? afterSkill(now) : []),
      ...(isHook ? asHook(now) : []),
    ]);
    return one;
  };
}
