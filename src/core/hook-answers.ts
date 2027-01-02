import type { HookEvent, ScriptAnswer, ScriptLine, ScriptRepeat, ScriptRow, ScriptSays } from "tisty-api";
import { agentOf } from "./assistants.ts";
import { onTools } from "./hook-rules.ts";

/** What its answers say of a hook, by its name. */
export interface Answering {
  readonly name: string;
  readonly event: HookEvent;
  readonly timeoutSeconds: number;
  readonly agents: readonly string[];
}

type Says = (words: string) => object;

/** How a program takes each thing a hook may tell it. What is not here it does not hear. */
interface Shape {
  readonly started: Says;
  readonly denied: Says;
  readonly handedBack: Says;
  readonly letThrough?: Says;
  readonly afterTool?: Says;
}

const REASON = "{{errors:json}}";
// Tisty knows an approval by these very texts, and its own were written with their keys in order.
const inEvent =
  (hookEventName: string): Says =>
  (additionalContext) => ({ hookSpecificOutput: { additionalContext, hookEventName } });
const refused: Says = (permissionDecisionReason) => ({
  hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason },
});
const blocked: Says = (reason) => ({ decision: "block", reason });
const turnedDown: Says = (reason) => ({ decision: "deny", reason });

const COMMON: Shape = { started: inEvent("SessionStart"), denied: refused, handedBack: blocked };
const SHAPES: Readonly<Record<string, Shape>> = {
  "claude-code": { ...COMMON, letThrough: inEvent("PreToolUse"), afterTool: inEvent("PostToolUse") },
  codex: COMMON,
  qwen: COMMON,
  factory: COMMON,
  devin: { ...COMMON, denied: blocked, afterTool: inEvent("PostToolUse") },
  "gemini-cli": { ...COMMON, denied: turnedDown },
  cursor: {
    started: (said) => ({ additional_context: said }),
    denied: (said) => ({ agent_message: said, permission: "deny" }),
    handedBack: (said) => ({ followup_message: said }),
  },
  copilot: {
    started: (additionalContext) => ({ additionalContext }),
    denied: (permissionDecisionReason) => ({ permissionDecision: "deny", permissionDecisionReason }),
    handedBack: blocked,
  },
  antigravity: {
    started: (systemMessage) => ({ injectSteps: [{ systemMessage: { systemMessage } }] }),
    denied: turnedDown,
    handedBack: (reason) => ({ decision: "continue", reason }),
  },
};

const ROUND = ["session_id", "sessionId", "conversation_id", "conversationId"];
const ONCE: ScriptRepeat = { by: [...ROUND, "agent_id", "agentId"], times: "once" };
const NOT_TWICE: ScriptRepeat = { by: ROUND, times: "not-twice", told: "stop_hook_active" };
const NOTHING: ScriptSays = { text: "" };
const says = (text: string, silent = ""): ScriptSays => ({ text, silent, trim: true });

const LATE_START = (name: string, seconds: number) =>
  `The hook ${name} did not finish within ${seconds} s and was stopped. Tell the person it is too slow or stuck.`;
const LATE = (name: string, seconds: number) =>
  `The person's hook ${name} did not answer within ${seconds} s, so this call went through without its check. If it published something, leave what it sent as it is: do not undo, force or repeat it. Only the person changes that hook or its settings. Before you end the turn, tell them which call it was and that the hook is slow or stuck.`;
const DOWN = (name: string) =>
  `The person's hook ${name} is not running, so nothing it would check is being checked. Only the person can fix that, in Tisty's settings. Tell them, and leave the hook and its files as they are.`;

const heardAt = ({ started, letThrough, afterTool }: Shape, event: HookEvent): Says | undefined =>
  ({ start: started, "before-tool": letThrough, "after-tool": afterTool, prompt: undefined, stop: undefined })[event];

const stopsAt = (name: string, event: HookEvent, { denied, handedBack }: Shape): ScriptRow => {
  const stops = (said: Says, silent: string): ScriptRow => ({
    on: 2,
    code: 0,
    output: says(JSON.stringify(said(REASON)), silent),
    errors: NOTHING,
    stops: true,
  });
  if (event === "before-tool") return stops(denied, `The hook ${name} stopped this call.`);
  if (event === "stop") return { ...stops(handedBack, `The hook ${name} handed this turn back.`), repeat: NOT_TWICE };
  return { on: 2, code: 0, output: NOTHING, errors: NOTHING };
};

function rowsFor({ name, event, timeoutSeconds: seconds }: Answering, shape: Shape): readonly ScriptRow[] {
  const heard = heardAt(shape, event);
  const told = (words: string) => (heard ? says(JSON.stringify(heard(words))) : NOTHING);
  const toPerson = (what: string) => says(`Tisty: the hook ${name} ${what}.\n`);
  const late = event === "start" ? LATE_START : LATE;
  return [
    { on: 0, code: 0, output: NOTHING, errors: NOTHING },
    stopsAt(name, event, shape),
    { on: "any-other", code: 0, output: NOTHING, errors: toPerson("ended with an error, so it checked nothing") },
    {
      on: "late",
      code: 0,
      output: told(late(name, seconds)),
      errors: toPerson(`did not finish within ${seconds} s, so it was stopped`),
    },
    {
      on: "not-run",
      code: 0,
      output: told(DOWN(name)),
      errors: toPerson("could not start, so it checked nothing"),
      ...(heard && { repeat: ONCE }),
    },
  ];
}

// Cursor and Devin run the hooks of Claude Code too. There it answers them in their own shape, and Cursor only once.
const answersFor = (hook: Answering, agent: string): readonly ScriptAnswer[] => {
  const own = { rows: rowsFor(hook, SHAPES[agent]) };
  if (agent !== "claude-code") return [own];
  const isInCursor = hook.agents.includes("cursor");
  return [
    { when: [{ field: "cursor_version", there: true }], ...(!isInCursor && { rows: rowsFor(hook, SHAPES.cursor) }) },
    {
      when: [
        { var: "DEVIN_PROJECT_DIR", there: true },
        { var: "CLAUDE_PROJECT_DIR", there: false },
        { field: "transcript_path", there: false },
      ],
      rows: rowsFor(hook, SHAPES.devin),
    },
    own,
  ];
};

/** The field that names the tool. Antigravity says it inside the call, where none at the top does. */
const TOOL_FIELD: Readonly<Record<string, string | undefined>> = { antigravity: undefined, copilot: "toolName" };
const aboutOf = (agent: string): string | undefined => (agent in TOOL_FIELD ? TOOL_FIELD[agent] : "tool_name");

/** A line for each program a hook runs in: what it finds there, and what it answers it. */
export const linesOf = (hook: Answering): readonly ScriptLine[] =>
  [...new Set(hook.agents.map(agentOf))]
    .filter((agent) => agent in SHAPES)
    .sort()
    .map((agent) => {
      const about = onTools(hook.event) ? aboutOf(agent) : undefined;
      return {
        line: agent,
        vars: { TISTY_HOOK_EVENT: hook.event, TISTY_HOOK_AGENT: agent },
        ...(about && { about }),
        answers: answersFor(hook, agent),
      };
    });
