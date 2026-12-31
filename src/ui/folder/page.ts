import type { AgentRow } from "tisty-api";
import { each, made, place, say } from "../../../sdk/draw.ts";
import { type Asks, IDLE, idleSkills, shelvesOf, stageOf } from "../../core/folder.ts";
import type { FolderActions, FolderNow } from "./actions.ts";
import { type Drawn, foundHooks, newHook, newSkill } from "./dialogs.ts";
import { focusIn } from "../focus.ts";
import { type Folding, folding } from "../folding.ts";
import { glyph } from "../icons.ts";
import { button, linked, unread } from "../parts.ts";
import { shelves } from "./shelves.ts";
import { reviewShort } from "./short.ts";
import { syncing } from "./syncing.ts";
import { waits } from "./waits.ts";

interface Tools {
  readonly act: FolderActions;
  redraw(): void;
}

function heading({ act }: Tools) {
  const title = made("h1", {}, glyph("robot", 19));
  const named = made("span");
  title.append(named);
  const skill = button("action", () => act.ask("skill"), "plus");
  let hookAsks: Asks = "hook";
  const hook = button("action", () => act.ask(hookAsks), "plus");
  const again = button("action", () => act.lookAgain(), "refresh");
  const acts = made("div", { className: "actions" });
  const many = made("p");
  const one = made("header", {}, title, acts, many);
  return (now: FolderNow): HTMLElement => {
    const { read, rights, busy, words } = now;
    const { t, perCount } = words;
    const stage = stageOf(read.state);
    const isBrought = stage !== "unbrought";
    const all = shelvesOf(read);
    const papers = all.reduce((sum, { papers: held }) => sum + held.length, 0);
    const shown = all.filter(({ name }) => name).length;
    const fresh = read.filesNew > 0 ? perCount("agentsNewMany", read.filesNew) : "";
    hookAsks = rights.add ? "hook" : "found";
    say(named, t("agentsName"));
    title.className = stage === "syncs" ? "syncs" : "";
    say(
      many,
      papers > 0
        ? [perCount("foldersAre", shown), perCount("papersInAll", papers)].join(" · ")
        : t("folderHoldsNothing"),
    );
    place(acts, [
      rights.add && isBrought ? skill.draw({ label: t("skillNew"), disabled: busy }) : null,
      (rights.add || rights.hooks) && isBrought ? hook.draw({ label: t("agentHookNew"), disabled: busy }) : null,
      rights.write && isBrought && (rights.bring || stage === "syncs")
        ? again.draw({ label: t("agentsRescan"), count: fresh, disabled: busy })
        : null,
    ]);
    place(one, [title, acts, isBrought ? many : null]);
    return one;
  };
}

/** What Tisty can do with the files of the assistants, before it was ever told to. */
function firstTime({ act }: Tools) {
  const title = made("p", { className: "about" });
  const lead = made("p");
  const start = made("button", { type: "button", className: "main" });
  const one = made("section", { className: "first" }, title, lead, start);
  return ({ read, rights, busy, words }: FolderNow): HTMLElement => {
    const isPaused = read.state.consented && !read.state.allOn;
    start.onclick = () => (isPaused ? act.setSync(true) : act.runSync());
    say(title, words.t("agentsFirstTitle"));
    say(lead, words.t("agentsFirstLead"));
    say(start, words.t("agentsBring"));
    start.disabled = busy;
    place(one, [title, lead, rights.write ? start : null]);
    return one;
  };
}

function idle({ act }: Tools) {
  const title = made("h2");
  const rows = each(
    ({ id }: AgentRow) => id,
    ({ id }) => {
      const name = linked(() => act.openDoc(id));
      const one = made("li");
      return ({ label }: AgentRow, { rights }: FolderNow): HTMLElement => {
        place(one, [name(label, rights.open)]);
        return one;
      };
    },
  );
  const list = made("ul", { className: "idle" });
  const one = made("section", { className: "shelf", id: IDLE }, title, list);
  return (now: FolderNow): HTMLElement | null => {
    const { read, words } = now;
    const all = idleSkills(read);
    if (all.length === 0) return null;
    say(title, words.perCount("skillsUnused", all.length));
    place(list, rows(all, now));
    return one;
  };
}

function windowOf(tools: Tools) {
  const title = made("h2", { id: "asked" });
  const trouble = made("p", { className: "trouble", role: "alert" });
  const one = made("dialog", {
    oncancel: (closing: Event) => {
      closing.preventDefault();
      tools.act.ask(null);
    },
  });
  one.setAttribute("aria-labelledby", title.id);
  let shown: { readonly asks: Asks; draw(now: FolderNow): Drawn } | null = null;
  const makes = (asks: Asks, now: FolderNow) => {
    if (asks === "found") return foundHooks(tools);
    if (asks === "short") return reviewShort(tools);
    return asks === "hook" ? newHook(tools, now) : newSkill(tools, asks === "skill");
  };
  return {
    one,
    draw(now: FolderNow): void {
      if (!now.asks || (now.asks === "short" && now.read.short.length === 0)) {
        shown = null;
        if (one.open) one.close();
        return;
      }
      if (shown?.asks !== now.asks) shown = { asks: now.asks, draw: makes(now.asks, now) };
      const [named, inside] = shown.draw(now);
      say(title, named);
      say(trouble, now.trouble ?? "");
      place(one, [title, now.trouble ? trouble : null, ...inside]);
      if (!one.open) one.showModal();
    },
  };
}

function body(tools: Tools, fold: Folding) {
  const [head, first, sync, unused] = [
    heading(tools),
    firstTime(tools),
    syncing(tools),
    idle(tools),
  ];
  const [awaits, held] = [waits(tools, fold), shelves(tools)];
  const trouble = made("p", { className: "trouble", role: "alert" });
  const one = made("main");
  return (now: FolderNow): HTMLElement => {
    say(trouble, now.trouble ?? "");
    place(one, [
      head(now),
      now.trouble && !now.asks ? trouble : null,
      stageOf(now.read.state) === "unbrought" ? first(now) : null,
      awaits(now),
      sync(now),
      ...held(now),
      unused(now),
    ]);
    return one;
  };
}

export interface FolderShown extends Omit<FolderNow, "read"> {
  /** Null until it is read. */
  readonly read: FolderNow["read"] | null;
}

/** Draws the page each time it is told it. */
export function openFolder(into: Element, act: FolderActions): (shown: FolderShown) => void {
  let last: FolderShown | null = null;
  const redraw = () => last && draw(last);
  const fold = folding(redraw);
  const tools: Tools = { act, redraw };
  const show = body(tools, fold);
  const asked = windowOf(tools);
  const failed = unread("unread", act.retry);
  const focus = focusIn(into);
  const why = ({ trouble, busy, words }: FolderShown) =>
    trouble && failed({ why: trouble }, busy, words.t("retry"));
  const draw = (shown: FolderShown) => {
    const { read, busy } = shown;
    if (busy && !last?.busy) focus.remember();
    last = shown;
    if (!read) return place(into, [why(shown) || null]);
    const now = { ...shown, read };
    place(into, [show(now), asked.one]);
    asked.draw(now);
    if (!busy) focus.giveBack();
  };
  return draw;
}
