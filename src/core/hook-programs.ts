import type { HookEvent, HookTools } from "tisty-api";
import { onTools } from "./hook-rules.ts";

type Tools = Exclude<HookTools, "any">;
type Json = string | number | readonly Json[] | { readonly [key: string]: Json };
export type HookItem = { readonly [key: string]: Json };

/** What another program runs, and with what. */
export interface Run {
  readonly program: string;
  readonly args: readonly string[];
  readonly isWindows: boolean;
}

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
}

interface Program {
  readonly moments: Partial<Record<HookEvent, string>>;
  /** What it calls the tools of each kind. A kind that is not here runs no hook. */
  readonly tools: Partial<Record<Tools, string>>;
  readonly roots?: (name: string) => readonly string[];
  readonly item: (hook: HookAsked, run: Run, matcher: string | null) => HookItem;
}

// The script ends by itself first, so the program that called it is not the one that cuts it.
const SLACK_SECONDS = 2;
const secondsOf = ({ timeoutSeconds }: HookAsked): number => timeoutSeconds + SLACK_SECONDS;

const inCmd = ({ program, args }: Run) => `"${program}" ${args.join(" ")}`;
const inPowerShell = ({ program, args }: Run) =>
  `& '${program.replaceAll("'", "''")}' ${args.join(" ")}`;
const inPosix = ({ program, args }: Run) =>
  `'${program.replaceAll("'", "'\\''")}' ${args.join(" ")}`;
const byCmd = (run: Run) => (run.isWindows ? inCmd(run) : inPosix(run));
const byPowerShell = (run: Run) => (run.isWindows ? inPowerShell(run) : inPosix(run));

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

const said =
  (spoken: (run: Run) => string) =>
  (hook: HookAsked, run: Run, matcher: string | null): HookItem =>
    grouped({ type: "command", command: spoken(run), timeout: secondsOf(hook) }, matcher);

const named =
  (spoken: (run: Run) => string) =>
  (hook: HookAsked, run: Run, matcher: string | null): HookItem =>
    grouped(
      {
        name: `tisty-${hook.name}`,
        type: "command",
        command: spoken(run),
        timeout: secondsOf(hook) * 1000,
      },
      matcher,
    );

// Copilot refuses the call when the hook before it fails, so that one goes through a shell that never does.
const copilotItem = (hook: HookAsked, run: Run, matcher: string | null): HookItem => {
  const rest = { type: "command", timeoutSec: secondsOf(hook), ...matched(matcher) };
  if (hook.event !== "before-tool") return { ...rest, exec: run.program, args: run.args };
  return run.isWindows
    ? { ...rest, powershell: `${inPowerShell(run)}; exit 0` }
    : { ...rest, bash: `${inPosix(run)} || true` };
};

const PROGRAMS: Readonly<Record<string, Program>> = {
  "claude-code": {
    moments: PASCAL,
    tools: {
      shell: "^(Bash|PowerShell)$",
      write: "^(Write|Edit|MultiEdit|NotebookEdit)$",
      mcp: "^mcp__",
    },
    item: (hook, { program, args }, matcher) =>
      grouped({ type: "command", command: program, args, timeout: secondsOf(hook) }, matcher),
  },
  codex: {
    moments: PASCAL,
    tools: { shell: "^Bash$", write: "^apply_patch$", mcp: "^mcp__" },
    item: said(byCmd),
  },
  devin: {
    moments: PASCAL,
    tools: { shell: "^exec$", write: "^(write|edit|apply_patch)$", mcp: "^mcp__" },
    item: said(byCmd),
  },
  factory: {
    moments: PASCAL,
    tools: { shell: "^Execute$", write: "^(Create|Edit|ApplyPatch)$", mcp: "^.+___.+$" },
    roots: () => [],
    item: said(byCmd),
  },
  qwen: {
    moments: PASCAL,
    tools: { shell: "^run_shell_command$", write: "^(write_file|edit)$", mcp: "^mcp__" },
    item: named(byCmd),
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
    item: named(byPowerShell),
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
    item: (hook, run, matcher) => {
      const one = { type: "command", command: byCmd(run), timeout: secondsOf(hook) };
      return onTools(hook.event) ? grouped(one, matcher ?? "*") : one;
    },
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

/** Where a program takes that hook and what goes there, or null when it has no such moment or tools. */
export function hookPut(agent: string, hook: HookAsked, run: Run): HookPut | null {
  const [client] = agent.split("@");
  if (client === "cursor") {
    const [moment, matcher = null] = CURSOR[hook.event][hook.tools];
    const item = { command: byPowerShell(run), timeout: secondsOf(hook), ...matched(matcher) };
    return { at: ["hooks", moment], item };
  }
  const program = PROGRAMS[client];
  const moment = program?.moments[hook.event];
  const matcher = hook.tools === "any" ? null : program?.tools[hook.tools];
  if (!moment || matcher === undefined) return null;
  const roots = program.roots?.(hook.name) ?? ["hooks"];
  return { at: [...roots, moment], item: program.item(hook, run, matcher) };
}
