import type {
  AgentDoc,
  AgentLine,
  AgentPlace,
  ListOfVersionCard,
  MirrorCard,
  MirrorState,
  Thing,
  TistyMethods,
} from "tisty-api";
import type { Told } from "../src/core/mirrors.ts";
import { DOC } from "./samples.ts";

type Compared = TistyMethods["history.compare"]["value"];

const STANDS: Partial<Record<AgentPlace["state"]["kind"], MirrorState>> = {
  synced: "in-step",
  pending: "to-write",
  outside: "changed-outside",
  unproven: "changed-outside",
  both: "changed-both",
};
const LEFT: readonly MirrorState[] = ["waiting", "changed-outside", "changed-both", "missing"];

const standsOf = ({ state, theirs }: AgentPlace, { here }: AgentDoc): MirrorState => {
  if (here === "not-agreed") return "waiting";
  if (state.kind === "outside" && state.gone) return "missing";
  return theirs && !theirs.kept ? "waiting" : (STANDS[state.kind] ?? "cannot");
};

/** Where a mirror keeps a file of an assistant, from the path the card knows it by. */
const fileOf = ({ agent, path }: AgentPlace) => ({
  place: path.startsWith("{home}/.agents/") ? "agents" : agent,
  file: path.replace(/^\{home\}\/(?:[^/]+\/)?/, ""),
});

/** What names the change of a file that waits. */
export const clashOf = (path: string): string => `clash:${path}`;

/** The mirrors of the files of a document, each in one of its own. What is paused is not told, as before Tisty goes over to them. */
export const mirroredOf = (shown: AgentDoc | null, id = DOC): readonly MirrorCard[] =>
  (shown?.places ?? []).map((one, at) => {
    const to = fileOf(one);
    const state = standsOf(one, shown as AgentDoc);
    const review = LEFT.includes(state) ? clashOf(one.path) : null;
    const end = { to, part: null, state, review, against: null, rivals: [], changedAt: null, said: "", stopped: null };
    return {
      mirror: to.place === "agents" ? `${one.agent}-skills` : `${one.agent}-${at}`,
      of: { doc: id },
      way: "both",
      state,
      said: "",
      may: [],
      review,
      ends: [end],
    } satisfies Told as Told as MirrorCard;
  });

/** The copies of a file, latest first, as its place in the document has them. */
export const copiesIn = (shown: AgentDoc | null, of: Thing): ListOfVersionCard["items"] => {
  const at = shown?.places.find((one) => {
    const { place, file } = fileOf(one);
    return place === of.place && file === of.file;
  });
  return [...(at?.copies ?? [])]
    .sort((one, two) => Number(one.pinned) - Number(two.pinned) || two.copy - one.copy)
    .map(({ copy, bytes, pinned, savedAt }) => ({
      of: { ...of, version: String(copy) } as Thing,
      at: savedAt ?? "",
      bytes,
      by: null,
      name: null,
      first: pinned,
    }));
};

const CHANGE = { same: "same", tisty: "removed", file: "added" } as const;

/** The lines the card draws, as the comparison of any two things tells them. */
export const runsOf = (lines: readonly AgentLine[], cut = false): Compared => ({
  items: lines.map(({ side, text }) => ({ change: CHANGE[side], text, was: null, now: null })),
  cut,
  endings: lines.length > 0 && lines.every(({ side }) => side === "same"),
  veiled: 0,
  next: null,
});
