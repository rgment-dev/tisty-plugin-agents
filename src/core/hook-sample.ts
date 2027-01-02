import type { Answer, Body, HookEvent, HookTools } from "tisty-api";
import type { Trigger } from "./trigger.ts";

/** How trying a hook once ended. */
export interface Tried {
  readonly answer: Answer;
  readonly code: number | null;
  readonly error: Body | null;
  /** The ending of a script that nothing there runs, or null. */
  readonly needs: string | null;
  readonly timedOut: boolean;
  readonly tookMs: number | null;
}

const NOT_RUN = { code: null, error: null, needs: null, timedOut: false, tookMs: null } as const;
export const DECLINED: Tried = { answer: "declined", ...NOT_RUN };
export const endingOf = (name: string): string => name.slice(name.lastIndexOf(".") + 1);
export const nothingRuns = (name: string): Tried => ({ answer: "done", ...NOT_RUN, needs: endingOf(name) });

const SESSION = "tisty-try";

const TOOL: Readonly<Record<HookTools, string>> = {
  any: "Bash",
  shell: "Bash",
  write: "Write",
  mcp: "mcp__tisty__read",
};

const used = (tools: HookTools) => ({
  tool_name: TOOL[tools],
  tool_input: { command: "echo hello", file_path: "notes.md" },
});

const SAMPLE: Readonly<Record<HookEvent, (tools: HookTools) => object>> = {
  start: () => ({ hook_event_name: "SessionStart", source: "startup" }),
  prompt: () => ({ hook_event_name: "UserPromptSubmit", prompt: "hello" }),
  "before-tool": (tools) => ({ hook_event_name: "PreToolUse", ...used(tools) }),
  "after-tool": (tools) => ({ hook_event_name: "PostToolUse", ...used(tools), tool_response: { output: "hello" } }),
  stop: () => ({ hook_event_name: "Stop", stop_hook_active: false }),
};

/** What an assistant would tell a hook at its moment, made up for the person to try it. */
export const sampleOf = ({ event, tools, agents }: Trigger) => ({
  input: JSON.stringify({ session_id: SESSION, ...SAMPLE[event](tools) }),
  vars: { TISTY_HOOK_EVENT: event, TISTY_HOOK_AGENT: agents[0] },
});

/** The programs that run a script of each ending, where looking for them tells for sure that none does. */
const PROGRAMS: Readonly<Record<string, readonly string[]>> = {
  js: ["node"],
  ps1: ["powershell", "pwsh"],
  py: ["py", "python", "python3"],
};

export const programsFor = (name: string): readonly string[] => PROGRAMS[endingOf(name)] ?? [];
