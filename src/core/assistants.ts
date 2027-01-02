export const ASSISTANTS: readonly (readonly [string, string])[] = [
  ["claude", "Claude"],
  ["codex", "Codex"],
  ["copilot", "Copilot"],
  ["gemini", "Gemini"],
  ["cursor", "Cursor"],
  ["dsh", "DeepSeek Harness"],
];

/** Those that only read the skills for all. */
const READERS: Readonly<Record<string, string>> = { kiro: "Kiro", cline: "Cline", antigravity: "Antigravity" };

export const assistantNamed = (id: string): string =>
  ASSISTANTS.find(([one]) => one === id)?.[1] ?? READERS[id] ?? id;

const ALL = "global";
const rank = (level: string): number => {
  if (level === ALL) return -1;
  const at = ASSISTANTS.findIndex(([id]) => id === level);
  return at < 0 ? ASSISTANTS.length : at;
};
/** What is for all first, and then each assistant in its place. */
export const byRank = (one: string, two: string): number => rank(one) - rank(two) || one.localeCompare(two);

// A hook names its agents by the ids of the connections, which are not those of the folders in AGENTS.
const HOOK_AGENTS: Readonly<Record<string, string>> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  cursor: "Cursor",
  copilot: "GitHub Copilot CLI",
  antigravity: "Antigravity CLI",
  "gemini-cli": "Gemini CLI",
  qwen: "Qwen Code",
  factory: "Factory Droid",
  devin: "Devin Desktop",
};
/** The folder of each, where it is not called as it. */
const HOOK_PLACES: Readonly<Record<string, string>> = { "claude-code": "claude", "gemini-cli": "gemini" };
const COPILOT_HOME = /^copilot@[a-z0-9-]+$/;

export const hookAgentNamed = (id: string): string =>
  HOOK_AGENTS[id] ?? (COPILOT_HOME.test(id) ? `${HOOK_AGENTS.copilot} · ${id}` : id);

/** The program a hook runs in, whichever of its folders it names. */
export const agentOf = (id: string): string => id.split("@")[0];

/** What the folder of that program is called. */
export const hookPlaceOf = (id: string): string => HOOK_PLACES[id] ?? id;

/** The assistants that run hooks. */
export const hookAgents: readonly string[] = Object.keys(HOOK_AGENTS);

/** Those whose folder is one of these. */
export const hookAgentsIn = (places: readonly { readonly place: string }[]): readonly string[] =>
  hookAgents.filter((id) => places.some(({ place }) => place === hookPlaceOf(id)));
