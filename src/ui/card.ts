import type { AgentPlace, CardChangedArgs, ReviewCard } from "tisty-api";
import { each, made, place, say } from "../../sdk/draw.ts";
import { touched } from "../core/places.ts";
import { faultsOf } from "../core/skill-head.ts";
import { isUnfitForAll, theirsOf } from "../core/standing.ts";
import type { Speech } from "../words/index.ts";
import type { Actions, Now, With } from "./actions.ts";
import { allowing } from "./allowing.ts";
import { copying } from "./copying.ts";
import { facts } from "./facts.ts";
import { focusIn } from "./focus.ts";
import { folding } from "./folding.ts";
import { head } from "./head.ts";
import { hereNote } from "./here.ts";
import { outside } from "./outside.ts";
import { button, line, readOnly, sometimes, unread } from "./parts.ts";
import { repair } from "./repair.ts";
import { faultSaid } from "./saying/skills.ts";
import { theirs } from "./theirs.ts";
import { proposal, unagreed } from "./waiting.ts";

/** A place that waits for another document that is written there. */
function heldSaid({ clash, heldBy }: AgentPlace, { t, fill }: Speech): HTMLElement {
  return made(
    "div",
    { className: "warning" },
    ...(clash || heldBy.length === 0 ? [line(t("agentHeldClash"))] : []),
    ...(heldBy.length > 0 ? [line(fill("agentHeldSaid", heldBy.join(", ")))] : []),
  );
}

/** A file its assistant no longer reads through, and the way to mend it. */
function unled({ act }: With) {
  const said = made("p");
  let file = "";
  const again = button("action", () => void act.addLead(file), "refresh");
  const one = made("div", { className: "warning" });
  return ({ name }: AgentPlace, { rights, busy, words }: Now): HTMLElement => {
    file = name;
    say(said, words.fill("agentUnledSaid", name));
    const label = words.t("agentsLeadAgain");
    place(one, [said, rights.spread ? again.draw({ label, disabled: busy }) : null]);
    return one;
  };
}

function body(tools: With) {
  const header = head(tools);
  const rows = facts(tools);
  const quiet = made("p", { className: "fronted" });
  const idle = made("p", { className: "fronted" });
  const idleSaid = made("span");
  const sync = button("link", () => void tools.act.setSync(true));
  const here = hereNote(tools);
  const waits = sometimes<Now, HTMLElement>(() => unagreed(tools));
  const proposed = sometimes<readonly [ReviewCard, Now], HTMLElement>(() => {
    const draw = proposal(tools);
    return ([one, now]) => draw(one, now);
  });
  const mending = repair(tools);
  const allows = allowing(tools);
  const own = each(
    ({ theirs: at, path }: AgentPlace) => at?.unit ?? path,
    () => theirs(tools),
  );
  const unfit = made("p", { className: "warning" });
  const trouble = made("p", { className: "trouble", role: "alert" });
  const partUnread = unread("trouble", tools.act.retry);
  const fronted = made("p", { className: "fronted" });
  const held = made("div");
  const leads = each(
    ({ path }: AgentPlace) => path,
    () => unled(tools),
  );
  const changed = sometimes<readonly [readonly AgentPlace[], Now], HTMLElement>(() => {
    const draw = outside(tools);
    return ([places, now]) => draw(places, now);
  });
  const faults = made("div", { className: "warning" });
  const copies = copying(tools);
  const one = made("section");

  return (now: Now, why: string | null, goesOn: boolean): HTMLElement => {
    const { read, words } = now;
    const { doc, use } = read;
    const inState = (kind: AgentPlace["state"]["kind"]) =>
      doc.places.filter((place) => place.state.kind === kind);
    const waiting = inState("held").filter((place) => !place.theirs);
    const differ = doc.places.filter(touched);
    const amiss = faultsOf(doc, read.body, doc.here === "other-computer" ? undefined : use);
    one.ariaLabel = words.t("agentCard");
    say(trouble, why ?? "");
    say(fronted, words.t("agentFrontedSaid"));
    readOnly(
      held,
      waiting.map((place) => heldSaid(place, words)),
    );
    readOnly(
      faults,
      amiss.map((fault) => line(faultSaid(fault, words))),
    );
    const isIdle = doc.places.length === 0 && (doc.here === "applied" || doc.here === "away");
    say(quiet, words.t("agentNowhere"));
    say(idleSaid, `${words.t("agentsNotSynced")} · `);
    place(idle, [
      idleSaid,
      now.rights.spread ? sync.draw({ label: words.t("agentsSync"), disabled: now.busy }) : null,
    ]);
    say(unfit, words.t("agentRuleNameUnfit"));
    place(one, [
      header(now),
      rows(now, goesOn),
      why ? trouble : null,
      now.partUnread
        ? partUnread(
            { what: words.t(now.partUnread.what), why: now.partUnread.why },
            now.busy,
            words.t("retry"),
          )
        : null,
      isIdle ? quiet : null,
      doc.folderOff ? idle : null,
      here(now),
      waits(doc.here === "not-agreed" ? now : null),
      proposed(read.proposed ? [read.proposed, now] : null),
      inState("fronted").length > 0 ? fronted : null,
      waiting.length > 0 ? held : null,
      ...leads(inState("unled"), now),
      changed(differ.length > 0 ? [differ, now] : null),
      allows(now),
      mending(now),
      ...own(theirsOf(doc.places), now),
      isUnfitForAll(doc) ? unfit : null,
      amiss.length > 0 ? faults : null,
      copies(now),
    ]);
    return one;
  };
}

export interface Shown extends Omit<Now, "read"> {
  readonly told: CardChangedArgs;
  /** Null until it is read, and for a document that carries nothing of an assistant. */
  readonly read: Now["read"] | null;
  /** Why the last thing was not done or read, or null. */
  readonly trouble: string | null;
}

/** Draws the card each time it is told it. What the parts of one document know is not kept for the next. */
export function openCard(
  into: Element,
  actionsOf: (id: string) => Actions,
  retry: () => void,
  drawn: () => void,
): (shown: Shown) => void {
  let last: Shown | null = null;
  const redraw = () => last && draw(last);
  const fold = folding(redraw);
  const failed = [unread("unread", retry), unread("unread goes-on", retry)] as const;
  const focus = focusIn(into);
  const bodies = each(
    ({ told }: Shown & Pick<Now, "read">) => told.doc,
    ({ told }) => {
      const show = body({ act: actionsOf(told.doc), fold, redraw });
      return (now) => show(now, now.trouble, now.told.rowsAbove === true);
    },
  );
  const draw = (shown: Shown) => {
    const { told, read, trouble, busy, words } = shown;
    if (busy && !last?.busy) focus.remember();
    last = shown;
    const why = trouble && failed[told.rowsAbove ? 1 : 0]({ why: trouble }, busy, words.t("retry"));
    place(into, read ? bodies([{ ...shown, read }]) : [why || null]);
    if (!busy) focus.giveBack();
    drawn();
  };
  return draw;
}
