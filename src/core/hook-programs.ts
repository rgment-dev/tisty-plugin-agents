import type { HookEvent, HookTools, LineFor, MirrorCall } from "tisty-api";
import { agentOf } from "./assistants.ts";
import { onTools } from "./hook-rules.ts";

type Tools = Exclude<HookTools, "any">;
type Json = string | number | readonly Json[] | { readonly [key: string]: Json };
export type HookItem = { readonly [key: string]: Json };

export interface HookAsked {
  readonly name: string;
  readonly event: HookEvent;
  readonly tools: HookTools;
  readonly timeoutSeconds: number;
}

/** Where a program keeps a hook, and what it is there. */
export interface HookPut {
  /** The list, by its keys. */
  readonly at: readonly string[];
  readonly item: HookItem;
  /** What in it stands for the line that runs the script. */
  readonly calls: readonly MirrorCall[];
  /** What the file has to say too for its program to take it. */
  readonly version?: true;
}

/** The script of a hook, as the person approves it, and whether it runs on Windows itself. */
export interface Script {
  readonly script: string;
  readonly isWindows: boolean;
}

interface Program {
  readonly moments: Partial<Record<HookEvent, string>>;
  /** What it calls the tools of each kind. A kind that is not here runs no hook. */
  readonly tools: Partial<Record<Tools, string>>;
  readonly roots?: (name: string) => readonly string[];
  readonly item: (hook: HookAsked, matcher: string | null, isWindows: boolean) => HookItem;
  /** How the line that runs it is written on Windows, or that it goes as a program and what it is started with. */
  readonly calledBy: LineFor | "parts";
  readonly version?: true;
}

// The script ends by itself first, so the program that called it is not the one that cuts it.
const SLACK_SECONDS = 2;
const secondsOf = ({ timeoutSeconds }: HookAsked): number => timeoutSeconds + SLACK_SECONDS;

const LINE = "{line}";
const PROGRAM = "{program}";
const ARGS = "{args}";

const matched = (matcher: string | null): HookItem => (matcher === null ? {} : { matcher });
const grouped = (run: HookItem, matcher: string | null): HookItem => ({
  ...matched(matcher),
  hooks: [run],
});

const PASCAL = {
  start: "SessionStart",
  prompt: "UserPromptSubmit",
  "before-tool": "PreToolUse",
  "after-tool": "PostToolUse",
  stop: "Stop",
} as const;

const said = (hook: HookAsked, matcher: string | null): HookItem =>
  grouped({ type: "command", command: LINE, timeout: secondsOf(hook) }, matcher);

const named = (hook: HookAsked, matcher: string | null): HookItem =>
  grouped(
    { name: `tisty-${hook.name}`, type: "command", command: LINE, timeout: secondsOf(hook) * 1000 },
    matcher,
  );

// Copilot refuses the call when the hook before it fails, so that one goes through a shell that never does.
const copilotItem = (hook: HookAsked, matcher: string | null, isWindows: boolean): HookItem => {
  const rest = { type: "command", timeoutSec: secondsOf(hook), ...matched(matcher) };
  if (hook.event !== "before-tool") return { ...rest, exec: PROGRAM, args: ARGS };
  return isWindows ? { ...rest, powershell: `${LINE}; exit 0` } : { ...rest, bash: `${LINE} || true` };
};

const PROGRAMS: Readonly<Record<string, Program>> = {
  "claude-code": {
    moments: PASCAL,
    tools: {
      shell: "^(Bash|PowerShell)$",
      write: "^(Write|Edit|MultiEdit|NotebookEdit)$",
      mcp: "^mcp__",
    },
    item: (hook, matcher) =>
      grouped({ type: "command", command: PROGRAM, args: ARGS, timeout: secondsOf(hook) }, matcher),
    calledBy: "parts",
  },
  codex: {
    moments: PASCAL,
    tools: { shell: "^Bash$", write: "^apply_patch$", mcp: "^mcp__" },
    item: said,
    calledBy: "cmd",
  },
  devin: {
    moments: PASCAL,
    tools: { shell: "^exec$", write: "^(write|edit|apply_patch)$", mcp: "^mcp__" },
    item: said,
    calledBy: "cmd",
  },
  factory: {
    moments: PASCAL,
    tools: { shell: "^Execute$", write: "^(Create|Edit|ApplyPatch)$", mcp: "^.+___.+$" },
    roots: () => [],
    item: said,
    calledBy: "cmd",
  },
  qwen: {
    moments: PASCAL,
    tools: { shell: "^run_shell_command$", write: "^(write_file|edit)$", mcp: "^mcp__" },
    item: named,
    calledBy: "cmd",
  },
  "gemini-cli": {
    moments: {
      start: "SessionStart",
      prompt: "BeforeAgent",
      "before-tool": "BeforeTool",
      "after-tool": "AfterTool",
      stop: "AfterAgent",
    },
    tools: { shell: "^run_shell_command$", write: "^(write_file|replace)$", mcp: "^mcp_" },
    item: named,
    calledBy: "powershell",
  },
  antigravity: {
    moments: {
      start: "SessionStart",
      "before-tool": "PreToolUse",
      "after-tool": "PostToolUse",
      stop: "Stop",
    },
    tools: {
      shell: "^run_command$",
      write:
        "^(write_file|edit_file|write_to_file|replace_file_content|multi_replace_file_content)$",
      mcp: "^(call_mcp_tool$|mcp_)",
    },
    roots: (name) => [`tisty-${name}`],
    item: (hook, matcher) => {
      const one = { type: "command", command: LINE, timeout: secondsOf(hook) };
      return onTools(hook.event) ? grouped(one, matcher ?? "*") : one;
    },
    calledBy: "cmd",
  },
  copilot: {
    moments: {
      start: "sessionStart",
      prompt: "userPromptSubmitted",
      "before-tool": "preToolUse",
      "after-tool": "postToolUse",
      stop: "agentStop",
    },
    tools: {
      shell: "^(bash|powershell)$",
      write: "^(create|edit|apply_patch|str_replace_editor)$",
    },
    item: copilotItem,
    calledBy: "powershell",
    version: true,
  },
};

// Cursor has a moment for each kind of tool, in place of a matcher.
const CURSOR: Readonly<Record<HookEvent, Readonly<Record<HookTools, readonly [string, string?]>>>> =
  {
    start: always("sessionStart"),
    prompt: always("beforeSubmitPrompt"),
    stop: always("stop"),
    "before-tool": {
      any: ["preToolUse"],
      shell: ["beforeShellExecution"],
      write: ["preToolUse", "Write"],
      mcp: ["beforeMCPExecution"],
    },
    "after-tool": {
      any: ["postToolUse"],
      shell: ["afterShellExecution"],
      write: ["afterFileEdit"],
      mcp: ["afterMCPExecution"],
    },
  };

function always(moment: string) {
  return { any: [moment], shell: [moment], write: [moment], mcp: [moment] } as const;
}

type Gives = "program" | "args";
/**
 * The line that runs the script, where the item says that text. A program that is started without a shell takes apart what
 * to start and what with, and one that must never fail wraps the line in more words.
 */
const callOf = (
  instead: string,
  more: { readonly line: string; readonly script: string; readonly windows?: LineFor },
  how: { readonly gives?: Gives; readonly within?: true } = {},
): MirrorCall => ({ instead, ...more, ...how });

const callsIn = (item: HookItem, agent: string, script: string, windows?: LineFor): readonly MirrorCall[] => {
  const text = JSON.stringify(item);
  const to = { script, line: agent };
  if (text.includes(PROGRAM)) return [callOf(PROGRAM, to, { gives: "program" }), callOf(ARGS, to, { gives: "args" })];
  const isWhole = text.includes(JSON.stringify(LINE));
  return [callOf(LINE, { ...to, ...(windows && { windows }) }, isWhole ? {} : { within: true })];
};

/** Where a program takes that hook and what goes there, or null when it has no such moment or tools. */
export function hookPut(id: string, hook: HookAsked, { script, isWindows }: Script): HookPut | null {
  const agent = agentOf(id);
  if (agent === "cursor") {
    const [moment, matcher = null] = CURSOR[hook.event][hook.tools];
    const item = { command: LINE, timeout: secondsOf(hook), ...matched(matcher) };
    return { at: ["hooks", moment], item, calls: callsIn(item, agent, script, "powershell"), version: true };
  }
  const program = PROGRAMS[agent];
  const moment = program?.moments[hook.event];
  const matcher = hook.tools === "any" ? null : program?.tools[hook.tools];
  if (!moment || matcher === undefined) return null;
  const roots = program.roots?.(hook.name) ?? ["hooks"];
  const item = program.item(hook, matcher, isWindows);
  const windows = program.calledBy === "parts" ? undefined : program.calledBy;
  const calls = callsIn(item, agent, script, windows);
  return { at: [...roots, moment], item, calls, ...(program.version && { version: true }) };
}
