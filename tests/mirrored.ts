import type {
  AgentLine,
  DocRead,
  FieldsRead,
  FolderCard,
  ListOfVersionCard,
  MirrorCard,
  MirrorPaused,
  MirrorState,
  PlaceCard,
  Thing,
  TistyMethods,
} from "tisty-api";
import { type CardFile, filesIn } from "../src/core/card-files.ts";
import { type Carried, carriedIn } from "../src/core/carried.ts";
import type { Here } from "../src/core/here.ts";
import { leadOf, mirrorOf } from "../src/core/links.ts";
import { keptIn, type Told } from "../src/core/mirrors.ts";
import { SYNCED_PLACES } from "../src/core/suggested.ts";
import { DOC } from "./samples.ts";
import { ALL_FOLDERS, type Place, place, type Shown } from "./shown.ts";

type Compared = TistyMethods["history.compare"]["value"];

type Still = Omit<MirrorPaused, "by" | "of"> & { readonly by: string; readonly of: { readonly doc: string } | null };

const COMPUTER = "on-a1";

/** An assistant no version of the plugin knows. */
const UNKNOWN = "newcomer";

const addressOf = ({ here, kind, level, name }: Shown) =>
  `${here === "newer" ? UNKNOWN : level === "shared" ? "codex" : level}/${kind}/${name}`;

/** Each folder Tisty writes in for the assistants, with where it is by default. */
const ROOTS = SYNCED_PLACES.map((one) => ({
  place: one.place,
  root: one.at.replace(/^\{env:\w+\|(\{home\}[^}]*)\}/, "$1"),
})).sort((one, two) => two.root.length - one.root.length);

/** The file a mirror keeps, from the path the card knows it by. */
export const fileAt = (path: string): { readonly place: string; readonly file: string } => {
  const at = ROOTS.find(({ root }) => path.startsWith(`${root}/`));
  if (!at) throw new Error(`no assistant keeps ${path}`);
  return { place: at.place, file: path.slice(at.root.length + 1) };
};

/** What names the change of a file that waits. */
export const clashOf = (path: string): string => `clash:${path}`;
export const rivalId = (at: number): string => `rival-${at}`;

const LEFT: readonly MirrorState[] = ["waiting", "changed-outside", "changed-both", "missing"];
const WAITED_AT = "2026-06-10T09:00:00Z";
const NOWHERE: readonly Here[] = ["other-computer", "other-memory", "newer", "apart"];
const HERE: Partial<Record<Here, Pick<Place, "state" | "changedAt">>> = {
  waiting: { state: "waiting", changedAt: null },
  "not-agreed": { state: "waiting", changedAt: WAITED_AT },
  contested: { state: "shared", changedAt: null },
  declined: { state: "paused", changedAt: null },
  aside: { state: "paused", changedAt: null },
};

const standing = ({ here, places, isOff }: Shown): readonly Place[] => {
  if (NOWHERE.includes(here)) return [];
  const told = HERE[here];
  if (told) return (places.length > 0 ? places : [place()]).map((one) => ({ ...one, ...told }));
  return isOff ? places.map((one) => ({ ...one, state: "paused" })) : places;
};

const base = (mirror: string): Omit<Told, "ends" | "paused" | "state" | "of"> => ({
  mirror,
  way: "both",
  said: "",
  may: [],
  review: null,
});

/** The mirrors as they stand for the document of the card: one carries it, and each file is an end of it. */
export const mirroredOf = (shown: Shown | null, id = DOC): readonly MirrorCard[] => {
  if (!shown) return [];
  const mirror = mirrorOf(addressOf(shown)) ?? "all-rules";
  const by = "plugin";
  const of = { doc: id };
  const isStill = shown.here === "declined" || shown.here === "aside";
  const isFaced = ["waiting", "contested", "aside", "declined"].includes(shown.here);
  const all = standing(shown);
  const paused: readonly MirrorPaused[] = [
    ...(shown.isOff ? [{ by, of: null, place: null }] : []),
    ...(isStill ? [{ by, of, place: null }] : []),
    ...all.flatMap(({ path, isLeft, state }): readonly Still[] => {
      const to = fileAt(path).place;
      if (isLeft) return [{ by, of, place: to }];
      return state === "paused" && !isStill && !shown.isOff ? [{ by, of: null, place: to }] : [];
    }),
  ] as readonly MirrorPaused[];
  const ends = all.map(({ path, state, said, changedAt, isTheirs }) => {
    const to = fileAt(path) as Thing;
    const review = LEFT.includes(state) ? clashOf(path) : null;
    const why = isTheirs ? "stranger" : null;
    const rivals = isFaced ? shown.rivals.map((_, at) => ({ doc: rivalId(at) }) as Thing) : [];
    return { to, part: null, state, review, why, against: null, rivals, changedAt, said, stopped: null };
  });
  const none = { ...base(mirror), of: null, state: "in-step", ends: [], paused } satisfies Told;
  if (ends.length === 0) return [none as Told as MirrorCard];
  const line = leadOf(shown.level === "global" ? `shared-${shown.name}` : shown.name).mirror.mirror ?? "";
  const unled = { ...base(line), of: { own: line }, state: "missing", ends: [], paused: [] } satisfies Told;
  const card = { ...base(mirror), of, state: ends[0].state, review: ends.find((one) => one.review)?.review ?? null, ends, paused };
  return [card satisfies Told, ...(shown.isUnled ? [unled] : [])] as readonly Told[] as readonly MirrorCard[];
};

/** The folder of an assistant the person gave. */
export const given = (name: string): PlaceCard => {
  const root = ROOTS.find((one) => one.place === name)?.root ?? `{home}/.${name}`;
  return {
    place: name,
    kind: "folder",
    title: root.slice(root.lastIndexOf("/") + 1),
    state: "ready",
    uses: ["out", "obeyed", "in"],
    distro: null,
    once: false,
    suggested: root,
  };
};

export const placesFor = (shown: Shown | null): readonly PlaceCard[] => {
  if (!shown) return ALL_FOLDERS.map(given);
  const its = shown.places.map(({ path }) => fileAt(path).place);
  return [
    ...[...new Set([...shown.given, ...its])].map(given),
    ...shown.unset.map((one) => ({ ...given(one), state: "unset" as const })),
  ];
};

const COMPUTERS: readonly FolderCard[] = (["this", "other"] as const).map((computer) => ({
  id: `of-${computer}`,
  name: computer === "this" ? "Here" : "Pear",
  parent: null,
  computer,
  color: null,
  icon: null,
  shown: true,
}));

export const foldersFor = (shown: Shown | null): readonly FolderCard[] => [
  ...COMPUTERS,
  ...(shown?.rivals ?? []).flatMap(({ of, name }, at) =>
    of === "other" ? [{ ...COMPUTERS[1], id: `of-${rivalId(at)}`, name: name ?? "Pear" }] : [],
  ),
];

/** What a header says, one field on each line. */
const headed = (words: string): { readonly fields: FieldsRead | null; readonly rest: string } => {
  const [all, inner] = /^---\n([\s\S]*?)\n---\n/.exec(words) ?? [];
  if (all === undefined) return { fields: null, rest: words };
  const pairs = (inner ?? "").split("\n").flatMap((one) => {
    const [, name, said] = /^([\w-]+): ?(.*)$/.exec(one) ?? [];
    return name ? [[name, said ?? ""] as const] : [];
  });
  return { fields: Object.fromEntries(pairs), rest: words.slice(all.length) };
};

/** What Tisty tells of the words of the document of the card, or of another that goes to its file. */
export const wordsOf = (shown: Shown | null, text: string, id = DOC): Partial<DocRead> => {
  if (!shown) return { fields: {}, wordsFields: null };
  const at = shown.rivals.findIndex((_, one) => rivalId(one) === id);
  if (at >= 0) {
    const { title, of } = shown.rivals[at];
    return { id, title, fields: { agent: addressOf(shown) }, wordsFields: null, folder: of === "other" ? `of-${rivalId(at)}` : null };
  }
  const { fields, rest } = headed(text);
  const folder = shown.here.startsWith("other-") ? "of-other" : shown.of === "this" ? "of-this" : null;
  const isMarked = (folder === "of-this") !== (shown.here === "apart");
  const agent = addressOf(shown);
  return {
    title: shown.title,
    print: shown.print,
    fields: { ...fields, agent: isMarked ? [agent, COMPUTER] : agent },
    wordsFields: headed(rest).fields,
    folder,
  };
};

/** What the document of the card carries, as the plugin makes it out. */
export const carriedOf = (shown: Shown, body = "Use tabs\n"): Carried => {
  const text = `---\nagent: x\n---\n${body}`;
  const { fields = null, wordsFields = null } = wordsOf(shown, text);
  const carried = carriedIn({ body: text, fields, wordsFields, print: shown.print });
  if (!carried) throw new Error(`nothing is carried by ${shown.name}`);
  return carried;
};

/** Its files, as the plugin makes them out. */
export const filesOf = (shown: Shown, body: string | null = null, id = DOC): readonly CardFile[] =>
  filesIn(id, carriedOf(shown), body, keptIn(mirroredOf(shown, id) as readonly Told[]), placesFor(shown));

/** The copies of a file, latest first. */
export const copiesIn = (shown: Shown | null, of: Thing): ListOfVersionCard["items"] => {
  const at = shown?.places.find((one) => {
    const { place: its, file } = fileAt(one.path);
    return its === of.place && file === of.file;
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
