import type { ReviewCard, ReviewLeaning, SkillReader } from "tisty-api";
import { each, made, place, say } from "../../../sdk/draw.ts";
import { stamped } from "../../words/format.ts";
import { type Awaiting, draftsIn, filesChanged, WHYS, type Why } from "../../core/folder.ts";
import { type Made, madeBy } from "../../core/proposed.ts";
import type { Speech, Word } from "../../words/index.ts";
import type { FolderNow, FolderWith } from "./actions.ts";
import { notice } from "../notice.ts";
import { button, linked, unread } from "../parts.ts";
import { shortSkills } from "./short.ts";

const NAMED: Record<Exclude<Made, "memory">, Word> = {
  rule: "agentDraftRule",
  skill: "agentDraftSkill",
  hook: "agentDraftHook",
};

function whatOf(one: ReviewCard, { t, fill }: Speech): string {
  const { kind, name } = madeBy(one);
  if (kind === "memory") return t("agentDraftMemory");
  return kind ? fill(NAMED[kind], name) : name;
}

function draftBox({ act }: FolderWith) {
  const drawn = notice();
  return (one: ReviewCard, { rights, busy, words }: FolderNow): HTMLElement => {
    const { t, fill } = words;
    const what = whatOf(one, words);
    const choice = (leaning: ReviewLeaning, label: Word) => ({
      label: t(label),
      disabled: busy,
      press: () => act.settleDraft(one, leaning),
    });
    return drawn({
      title: one.by.name ? fill("agentDraftBy", one.by.name, what) : fill("agentDraftSomeone", what),
      at: stamped(words, one.at),
      warnings: [],
      lead: "",
      changes: [
        {
          key: "",
          files: [],
          warnings: [],
          lead: t(madeBy(one).kind === "hook" ? "agentDraftHookLead" : "agentDraftLead"),
          asides: [],
          sides: null,
          reaches: [],
          approve: rights.decide ? choice("take", "agentDraftApprove") : null,
          discard: rights.decide ? choice("leave", "agentDiscardChange") : null,
        },
      ],
    });
  };
}

/** Who waits for a yes to get the skills for all, each with the way to where it is given. */
function unaskedReaders({ act }: FolderWith) {
  const rows = each(
    ({ id }: SkillReader) => id,
    () => {
      const go = button("link", () => act.openSettings());
      return ({ name }: SkillReader, { words }: FolderNow) =>
        go.draw({ label: words.fill("skillReaderLater", name) });
    },
  );
  const one = made("p", { className: "files-waiting" });
  return (now: FolderNow): HTMLElement | null => {
    const { unasked } = now.read;
    if (unasked.length === 0 || !now.rights.open) return null;
    place(one, rows(unasked, now));
    return one;
  };
}

const LEAD: Record<Exclude<Why, "outside">, Word> = {
  approve: "folderToApprove",
  apply: "folderToApply",
  settle: "folderToSettle",
};

/** The documents that wait for one reason, each with the way to the card where it is settled. */
function awaiting({ act }: FolderWith) {
  const said = made("span");
  const rows = each(
    ({ id }: Awaiting) => id,
    ({ id }) => {
      const open = linked(() => act.openDoc(id));
      return ({ label }: Awaiting, { rights }: FolderNow) => open(label, rights.open);
    },
  );
  const one = made("p", { className: "files-waiting" });
  return (why: Why, now: FolderNow): HTMLElement | null => {
    const { awaited, words } = now;
    const docs = (awaited?.docs ?? []).filter((each) => each.whys.includes(why));
    if (docs.length === 0) return null;
    say(
      said,
      why === "outside"
        ? words.perCount("agentOutsideSaid", filesChanged(docs))
        : words.t(LEAD[why]),
    );
    place(one, [said, ...rows(docs, now)]);
    return one;
  };
}

/** What the assistants propose, while it may not be told: the way to allow it, or where to. */
export function untold({ act }: FolderWith) {
  const see = button("link", () => act.seeProposed());
  const one = made("p", { className: "files-waiting" });
  return ({ read, rights, busy, words }: FolderNow): HTMLElement | null => {
    if (rights.decide || !read.state.folder) return null;
    const { t } = words;
    place(one, [
      rights.asksToDecide
        ? see.draw({ label: t("agentAllowProposed"), disabled: busy })
        : made("span", {}, t("agentProposedDenied")),
    ]);
    return one;
  };
}

/** Everything that waits for the person, or null when nothing does. */
export function waits(tools: FolderWith) {
  const title = made("h2");
  const drafts = each(
    ({ review, print }: ReviewCard) => `${review}:${print}`,
    () => draftBox(tools),
  );
  const missed = unread("trouble", tools.act.retry);
  const files = made("span");
  const bring = button("link", () => tools.act.openImport());
  const waiting = made("p", { className: "files-waiting" });
  const short = shortSkills(tools);
  const unasked = unaskedReaders(tools);
  const awaited = WHYS.map((why) => [why, awaiting(tools)] as const);
  const one = made("section", { className: "waits" });
  return (now: FolderNow): HTMLElement | null => {
    const { read, rights, busy, words, proposalsUnread: why } = now;
    const made = draftsIn(read.proposals);
    const falls = short(now);
    const asks = unasked(now);
    const docs = awaited.flatMap(([why, drawn]) => drawn(why, now) ?? []);
    const brings = read.filesWaiting > 0 && rights.bring;
    if (made.length === 0 && why === null && !brings && !falls && !asks && docs.length === 0)
      return null;
    say(title, words.t("agentsWaitTitle"));
    say(files, `${words.perCount("agentsFilesWaiting", read.filesWaiting)} `);
    place(waiting, [files, bring.draw({ label: words.t("agentsMoreTitle") })]);
    place(one, [
      title,
      why === null
        ? null
        : missed({ what: words.t("agentProposedUnread"), why }, busy, words.t("retry")),
      ...docs,
      ...drafts(made, now),
      falls,
      asks,
      brings ? waiting : null,
    ]);
    return one;
  };
}
