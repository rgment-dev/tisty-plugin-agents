export const ASSISTANTS: readonly (readonly [string, string])[] = [
  ["claude", "Claude"],
  ["codex", "Codex"],
  ["copilot", "Copilot"],
  ["gemini", "Gemini"],
  ["cursor", "Cursor"],
  ["dsh", "DeepSeek Harness"],
];

export const assistantNamed = (id: string): string =>
  ASSISTANTS.find(([one]) => one === id)?.[1] ?? id;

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
const COPILOT_HOME = /^copilot@[a-z0-9-]+$/;

export const hookAgentNamed = (id: string): string =>
  HOOK_AGENTS[id] ?? (COPILOT_HOME.test(id) ? `${HOOK_AGENTS.copilot} · ${id}` : id);

/** The program a hook runs in, whichever of its folders it names. */
export const agentOf = (id: string): string => id.split("@")[0];

/** The assistants that run hooks. */
export const hookAgents: readonly string[] = Object.keys(HOOK_AGENTS);
