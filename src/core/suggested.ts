/** A folder of a program, as it is suggested to the person. */
export interface SuggestedPlace {
  readonly place: string;
  readonly at: string;
}

/**
 * Where each program keeps its things. Tisty knows a place by its name and this very text: changed, the person is asked
 * for that folder again.
 */
const FOLDERS: Readonly<Record<string, string>> = {
  claude: "{env:CLAUDE_CONFIG_DIR|{home}/.claude}",
  codex: "{env:CODEX_HOME|{home}/.codex}",
  agents: "{env:DSH_AGENTS_HOME|{home}/.agents}",
  copilot: "{env:COPILOT_HOME|{home}/.copilot}",
  gemini: "{env:GEMINI_CLI_HOME|{home}}/.gemini",
  cursor: "{home}/.cursor",
  dsh: "{env:DSH_HOME|{home}/.dsh}",
  kiro: "{home}/.kiro",
  cline: "{home}/.cline",
  antigravity: "{env:GEMINI_CLI_HOME|{home}}/.gemini/config",
  "antigravity-skills": "{home}/.gemini/config",
  "antigravity-own": "{home}/.gemini/antigravity",
};

/** Those that only take hooks. */
const HOOK_FOLDERS: Readonly<Record<string, string>> = {
  "copilot-other": "{home}/.copilot-*",
  "copilot-other-low": "{home}/.copilot_*",
  qwen: "{home}/.qwen",
  factory: "{home}/.factory",
};

const DEVIN = {
  windows: "{env:APPDATA|{home}/AppData/Roaming}/devin",
  others: "{env:XDG_CONFIG_HOME|{home}/.config}/devin",
} as const;

const told = (all: Readonly<Record<string, string>>): readonly SuggestedPlace[] =>
  Object.entries(all).map(([place, at]) => ({ place, at }));

export const SYNCED_PLACES = told(FOLDERS);

export const hookPlaces = (isWindows: boolean): readonly SuggestedPlace[] =>
  told({ ...HOOK_FOLDERS, devin: isWindows ? DEVIN.windows : DEVIN.others });
