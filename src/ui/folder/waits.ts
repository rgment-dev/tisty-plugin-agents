import type { AgentDraft, AgentLeaning, SkillReader } from "tisty-api";
import { each, made, place, say } from "../../../sdk/draw.ts";
import { stamped } from "../../words/format.ts";
import { type Awaiting, filesChanged, WHYS, type Why } from "../../core/folder.ts";
import type { Speech, Word } from "../../words/index.ts";
import type { FolderNow, FolderWith } from "./actions.ts";
import type { Folding } from "../folding.ts";
import { notice } from "../notice.ts";
import { button, linked, unread } from "../parts.ts";
import { shortSkills } from "./short.ts";

const NAMED: Record<Exclude<AgentDraft["kind"], "memory">, Word> = {
  rule: "agentDraftRule",
  skill: "agentDraftSkill",
  hook: "agentDraftHook",
};

const whatOf = ({ kind, name }: AgentDraft, { t, fill }: Speech): string =>
  kind === "memory" ? t("agentDraftMemory") : fill(NAMED[kind], name);

function draftBox({ act }: FolderWith, fold: Folding) {
  const drawn = notice(fold);
  return (one: AgentDraft, { rights, busy, words }: FolderNow): HTMLElement => {
    const { t, fill } = words;
    const what = whatOf(one, words);
    const choice = (leaning: AgentLeaning, label: Word) => ({
      label: t(label),
      disabled: busy,
      press: () => act.resolveDraft(one, leaning),
    });
    return drawn({
      title: one.via ? fill("agentDraftBy", one.via, what) : fill("agentDraftSomeone", what),
      at: stamped(words, one.at),
      warnings: [],
      lead: "",
      changes: [
        {
          key: "",
          files: [],
          warnings: [],
          lead: t(one.kind === "hook" ? "agentDraftHookLead" : "agentDraftLead"),
          asides: [],
          sides: null,
          whole: null,
          reaches: [],
          approve: rights.decide ? choice("approve", "agentDraftApprove") : null,
          discard: rights.decide ? choice("discard", "agentDiscardChange") : null,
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

/** Everything that waits for the person, or null when nothing does. */
export function waits(tools: FolderWith, fold: Folding) {
  const title = made("h2");
  const drafts = each(
    ({ id, print }: AgentDraft) => `${id}:${print}`,
    () => draftBox(tools, fold),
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
    const { read, rights, busy, words, draftsUnread: why } = now;
    const falls = short(now);
    const asks = unasked(now);
    const docs = awaited.flatMap(([why, drawn]) => drawn(why, now) ?? []);
    const brings = read.filesWaiting > 0 && rights.bring;
    if (read.drafts.length === 0 && why === null && !brings && !falls && !asks && docs.length === 0)
      return null;
    say(title, words.t("agentsWaitTitle"));
    say(files, `${words.perCount("agentsFilesWaiting", read.filesWaiting)} `);
    place(waiting, [files, bring.draw({ label: words.t("agentsMoreTitle") })]);
    place(one, [
      title,
      why === null
        ? null
        : missed({ what: words.t("agentDraftsUnread"), why }, busy, words.t("retry")),
      ...docs,
      ...drafts(read.drafts, now),
      falls,
      asks,
      brings ? waiting : null,
    ]);
    return one;
  };
}
