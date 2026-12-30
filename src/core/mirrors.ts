import type { AgentDoc, AgentPlace, AgentsState, MirrorCard, Thing } from "tisty-api";

// The kit does not name it yet: it comes with the Tisty that tells it.
export interface PausedPart {
  readonly of: Thing | null;
  readonly place: string | null;
}

export type Told = MirrorCard & { readonly paused?: readonly PausedPart[] };

/** What stands still: a mirror whole, one of its places, or one document of it. */
export interface Pause {
  readonly mirror: string;
  readonly doc: string | null;
  readonly place: string | null;
}

/** What the mirrors of the plugin keep. */
export interface Mirrored {
  /** Whether they are what keeps the files of the assistants: until Tisty goes over to them there is none. */
  readonly isKept: boolean;
  /** Null where Tisty does not tell them: then they are neither read nor said here. */
  readonly pauses: readonly Pause[] | null;
}

export const NOT_KEPT: Mirrored = { isKept: false, pauses: null };

export function keptIn(cards: readonly Told[]): Mirrored {
  if (cards.length === 0) return NOT_KEPT;
  if (cards.some((one) => one.paused === undefined)) return { isKept: true, pauses: null };
  const all = new Map<string, Pause>();
  for (const { mirror, paused = [] } of cards) {
    for (const { of, place } of paused) {
      const pause = { mirror, doc: of?.doc ?? null, place };
      if (!of || of.doc) all.set(JSON.stringify(pause), pause);
    }
  }
  return { isKept: true, pauses: [...all.values()] };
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

/** All that is paused with an assistant, as Tisty takes it. */
export const partsOf = (agent: string): readonly Part[] => [
  ...Object.keys(PLACES)
    .filter((place) => place !== SHARED && PLACES[place] === agent)
    .map((place) => ({ place })),
  ...(IN_SHARED[agent] ?? []).map((mirror) => ({ mirror, place: SHARED })),
];

const isPart = (agent: string, { mirror, doc, place }: Pause): boolean =>
  doc === null &&
  place !== null &&
  partsOf(agent).some((one) => one.place === place && (one.mirror ?? mirror) === mirror);

const isWhole = ({ doc, place }: Pause): boolean => doc === null && place === null;

/** The state with what is paused as the mirrors have it. */
export function pausedIn(state: AgentsState, { pauses }: Mirrored): AgentsState {
  if (!pauses) return state;
  const isOn = (agent: string) => !pauses.some((one) => isPart(agent, one));
  return {
    ...state,
    allOn: !pauses.some(isWhole),
    agents: state.agents.map((one) => ({ ...one, on: isOn(one.id) })),
  };
}

const STANDS: Partial<Record<AgentDoc["here"], AgentDoc["here"]>> = { applied: "declined" };
const GOES_ON: Partial<Record<AgentDoc["here"], AgentDoc["here"]>> = { declined: "applied" };

/** The document with what is paused as the mirrors have it. One that waits for its first yes goes on waiting for it. */
export function docPausedIn(id: string, doc: AgentDoc, { pauses }: Mirrored): AgentDoc {
  if (!pauses || doc.kind === "hook") return doc;
  const isAllOff = pauses.some(isWhole);
  const stood = (one: AgentPlace): AgentPlace => {
    if (isAllOff || pauses.some((pause) => isPart(one.agent, pause)))
      return one.state.kind === "no-consent" ? one : { ...one, state: { kind: "off" } };
    // Tisty writes it a moment after it goes on.
    return one.state.kind === "off" ? { ...one, state: { kind: "pending" } } : one;
  };
  const isStill = pauses.some((one) => one.doc === id && one.place === null);
  const here = (isStill ? STANDS : GOES_ON)[doc.here] ?? doc.here;
  return { ...doc, folderOff: isAllOff, here, places: doc.places.map(stood) };
}
