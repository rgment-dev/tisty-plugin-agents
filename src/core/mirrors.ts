import type { AgentDoc, AgentPlace, AgentsState, MirrorCard, MirrorEnd, MirrorState, MirrorWay } from "tisty-api";

/** A file of a mirror, with what waits for the person in it where Tisty tells it apart. */
export type End = MirrorEnd & {
  readonly review?: string | null;
  /** Which way it goes once the person says yes. */
  readonly asks?: MirrorWay | null;
  /** Why it stands so, where its state has more than one reason. */
  readonly why?: string | null;
};
export type Told = Omit<MirrorCard, "paused" | "ends"> &
  Partial<Pick<MirrorCard, "paused">> & { readonly ends: readonly End[] };

/** What stands still: a mirror whole, one of its places, or one document of it. */
export interface Pause {
  readonly mirror: string;
  readonly doc: string | null;
  readonly place: string | null;
}

/** What the window of what waits for the person opens with. */
export interface Waits {
  readonly review: string;
  /** False where other files of the document wait too: the window is of the first of them. */
  readonly isSure: boolean;
}

/** A file outside that keeps a document. */
export interface MirroredFile {
  readonly mirror: string;
  readonly doc: string;
  readonly place: string;
  readonly file: string;
  readonly state: MirrorState;
  /** How it stands, in the words of Tisty. */
  readonly said: string;
  readonly changedAt: string | null;
  /** Whether what waits for a yes is what the file says, and not what the document does. */
  readonly isComing: boolean;
  /** Whether what is there is of an assistant, and no document of Tisty wrote it. */
  readonly isTheirs: boolean;
  readonly waits?: Waits;
  /** The other documents that go to it. */
  readonly rivals?: readonly string[];
}

/** What the mirrors of the plugin keep. */
export interface Mirrored {
  /** Whether they are what keeps the files of the assistants: until Tisty goes over to them there is none. */
  readonly isKept: boolean;
  /** Null where Tisty does not tell them: then they are neither read nor said here. */
  readonly pauses: readonly Pause[] | null;
  /** The places the person took away, or has yet to choose here: nothing is written there, paused or not. */
  readonly unplaced: readonly Omit<Pause, "doc">[];
  readonly files: readonly MirroredFile[];
  /** What the plugin keeps of its own, by the mirror that puts it there. */
  readonly own: ReadonlyMap<string, MirrorState>;
  readonly mirrors: readonly string[];
}

export const NOT_KEPT: Mirrored = { isKept: false, pauses: null, unplaced: [], files: [], own: new Map(), mirrors: [] };

/** A file as every call takes it. */
export interface FileAt {
  readonly place: string;
  readonly file: string;
}

/** What Tisty calls a file that was there before any document went to it. */
const STRANGER = "stranger";
const LEFT_TO_THEM: readonly MirrorState[] = ["waiting", "changed-outside", "changed-both", "blank"];

const waitsIn = ({ review, ends }: Told, { state, review: own }: End): { readonly waits?: Waits } => {
  if (own !== undefined) return own === null ? {} : { waits: { review: own, isSure: true } };
  const asking = ends.filter((one) => LEFT_TO_THEM.includes(one.state)).length;
  // A file deleted outside is asked about only when nothing else of the document is.
  const isAsked = asking > 0 ? LEFT_TO_THEM.includes(state) : state === "missing";
  return review !== null && isAsked ? { waits: { review, isSure: asking <= 1 } } : {};
};

export function keptIn(cards: readonly Told[]): Mirrored {
  if (cards.length === 0) return NOT_KEPT;
  const unplaced = cards.flatMap(({ mirror, ends }) =>
    ends.flatMap(({ state, to }) => (state === "unplaced" && to.place ? [{ mirror, place: to.place }] : [])),
  );
  const files = cards.flatMap((card) => {
    const { mirror, of, ends } = card;
    return ends.flatMap((end) => {
      const { place, file } = end.to;
      if (!of?.doc || !place || !file) return [];
      const rivals = end.rivals.flatMap(({ doc }) => doc ?? []);
      const { state, said, changedAt, asks, why } = end;
      const stands = { state, said, changedAt, isComing: asks === "in", isTheirs: why === STRANGER };
      const kept = { mirror, doc: of.doc, place, file, ...stands };
      return [{ ...kept, ...waitsIn(card, end), ...(rivals.length > 0 && { rivals }) }];
    });
  });
  const own = new Map(cards.flatMap(({ mirror, of, state }) => (of?.own ? [[mirror, state] as const] : [])));
  const mirrors = [...new Set(cards.map(({ mirror }) => mirror))];
  const kept = { isKept: true, unplaced, files, own, mirrors };
  if (cards.some((one) => one.paused === undefined)) return { ...kept, pauses: null };
  const all = new Map<string, Pause>();
  for (const { mirror, paused = [] } of cards) {
    for (const { of, place } of paused) {
      const pause = { mirror, doc: of?.doc ?? null, place };
      if (!of || of.doc) all.set(JSON.stringify(pause), pause);
    }
  }
  return { ...kept, pauses: [...all.values()] };
}

const SHARED = "agents";
/** Each place Tisty writes in for the assistants, with the one it is turned off with. */
const PLACES: Readonly<Record<string, string>> = {
  claude: "claude",
  codex: "codex",
  [SHARED]: "codex",
  copilot: "copilot",
  gemini: "gemini",
  cursor: "cursor",
  dsh: "dsh",
  kiro: "kiro",
  cline: "cline",
  antigravity: "antigravity",
  "antigravity-skills": "antigravity",
  "antigravity-own": "antigravity",
};
// Several read that folder, so there each mirror goes with its own assistant.
const IN_SHARED: Readonly<Record<string, readonly string[]>> = {
  codex: ["codex-skills", "all-skills"],
  dsh: ["dsh-skills"],
};

export interface Part {
  readonly mirror?: string;
  readonly place?: string;
}

/** The assistant what goes there is turned off with. */
export const keeperOf = ({ mirror, place }: Omit<Pause, "doc">): string =>
  Object.keys(IN_SHARED).find((agent) => IN_SHARED[agent].includes(mirror) && place === SHARED) ?? PLACES[place ?? ""] ?? "";

/** All that is paused with an assistant, as Tisty takes it. */
export const partsOf = (agent: string): readonly Part[] => [
  ...Object.keys(PLACES)
    .filter((place) => place !== SHARED && PLACES[place] === agent)
    .map((place) => ({ place })),
  ...(IN_SHARED[agent] ?? []).map((mirror) => ({ mirror, place: SHARED })),
];

export const isIn = (agent: string, { mirror, place }: Omit<Pause, "doc">): boolean =>
  partsOf(agent).some((one) => one.place === place && (one.mirror ?? mirror) === mirror);

// Two of its folders hold the same skills under the same assistant.
const ENDS_IN: Readonly<Record<string, string>> = {
  "antigravity-skills": "config",
  "antigravity-own": "antigravity",
};

const holds = ({ agent, path }: AgentPlace, { mirror, place, file }: MirroredFile): boolean => {
  if (!isIn(agent, { mirror, place }) || !path.endsWith(`/${file}`)) return false;
  const root = path.slice(0, -file.length - 1);
  return !(place in ENDS_IN) || root.endsWith(`/${ENDS_IN[place]}`);
};

/** The file a place of the document is, as the mirrors name it, or null unless it can only be one. */
export function fileAt(at: AgentPlace, doc: string, files: readonly MirroredFile[]): FileAt | null {
  const all = new Map(
    files
      .filter((one) => one.doc === doc && holds(at, one))
      .map(({ place, file }) => [`${place}/${file}`, { place, file }]),
  );
  const [only] = all.values();
  return all.size === 1 ? only : null;
}

/** What the mirrors leave for the person to decide in that place of the document, or null when they leave nothing. */
export function waitsAt(at: AgentPlace, doc: string, files: readonly MirroredFile[]): Waits | null {
  const thing = fileAt(at, doc, files);
  if (!thing) return null;
  const its = files.filter((one) => one.doc === doc && one.place === thing.place && one.file === thing.file);
  return its.find(({ waits }) => waits)?.waits ?? null;
}

/** A file of the document that waits for the person's yes to what it says now, or undefined when none does. */
export const unagreedIn = (doc: string, files: readonly MirroredFile[]): MirroredFile | undefined =>
  files.find((one) => one.doc === doc && one.state === "waiting" && one.waits);

/** The other documents that go to a file of that one. */
export const rivalsOf = (doc: string, files: readonly MirroredFile[]): readonly string[] => [
  ...new Set(files.filter((one) => one.doc === doc).flatMap(({ rivals }) => rivals ?? [])),
];

/** What holds those documents, the widest first: while it stands, a part of it does not go on. */
export const holding = (docs: readonly string[], pauses: readonly Pause[]): readonly (Pause & { readonly doc: string })[] => {
  const all = pauses.flatMap(({ doc, ...rest }) => (doc !== null && docs.includes(doc) ? [{ ...rest, doc }] : []));
  return [...all.filter((one) => one.place === null), ...all.filter((one) => one.place !== null)];
};

export const isPart = (agent: string, pause: Pause): boolean => pause.doc === null && isIn(agent, pause);

// What Tisty says is off with no pause may only have been let go on a moment before, unless it has nowhere to go.
const goesOn = (agent: string, { unplaced }: Mirrored): boolean => !unplaced.some((one) => isIn(agent, one));

export const isWhole = ({ doc, place }: Pause): boolean => doc === null && place === null;

/** The state with what is paused as the mirrors have it. */
export function pausedIn(state: AgentsState, kept: Mirrored): AgentsState {
  const { pauses } = kept;
  if (!pauses) return kept.isKept ? { ...state, consented: true } : state;
  const isPaused = (agent: string) => pauses.some((one) => isPart(agent, one));
  return {
    ...state,
    consented: state.consented || kept.isKept,
    allOn: !pauses.some(isWhole),
    agents: state.agents.map((one) => ({
      ...one,
      on: !isPaused(one.id) && (one.on || goesOn(one.id, kept)),
    })),
  };
}

const STANDS: Partial<Record<AgentDoc["here"], AgentDoc["here"]>> = { applied: "declined" };
const GOES_ON: Partial<Record<AgentDoc["here"], AgentDoc["here"]>> = { declined: "applied" };

/** The document with what is paused as the mirrors have it. One that waits for its first yes goes on waiting for it. */
export function docPausedIn(id: string, doc: AgentDoc, kept: Mirrored): AgentDoc {
  const { pauses } = kept;
  if (!pauses || doc.kind === "hook") return doc;
  const isAllOff = pauses.some(isWhole);
  const stood = (one: AgentPlace): AgentPlace => {
    if (isAllOff || pauses.some((pause) => isPart(one.agent, pause)))
      return one.state.kind === "no-consent" ? one : { ...one, state: { kind: "off" } };
    // Tisty writes it a moment after it goes on.
    return one.state.kind === "off" && goesOn(one.agent, kept) ? { ...one, state: { kind: "pending" } } : one;
  };
  const its = pauses.filter((one) => one.doc === id);
  const leftAs = (one: AgentPlace): AgentPlace => {
    if (!one.theirs) return one;
    const place = fileAt(one, id, kept.files)?.place;
    return { ...one, theirs: { ...one.theirs, kept: place !== undefined && its.some((pause) => pause.place === place) } };
  };
  // A skill is taken out with its files, which leaves each place of it paused on its own.
  const goes = doc.kind === "skill" ? kept.files.filter((one) => one.doc === id) : [];
  const isStill =
    its.some((one) => one.place === null) ||
    (goes.length > 0 && goes.every(({ place }) => its.some((one) => one.place === place)));
  const here = (isStill ? STANDS[doc.here] : its.length === 0 && GOES_ON[doc.here]) || doc.here;
  return { ...doc, folderOff: isAllOff, here, places: doc.places.map((one) => leftAs(stood(one))) };
}
