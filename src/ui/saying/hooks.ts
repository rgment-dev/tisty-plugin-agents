import type {
  HookEntry,
  HookEvent,
  HookTools,
} from "tisty-api";
import { hookAgentNamed } from "../../core/assistants.ts";
import type { Override } from "../../core/droid-hooks.ts";
import type { Distro, Hook } from "../../core/hook-links.ts";
import { endingOf, type Tried } from "../../core/hook-sample.ts";
import { isShort, onTools, SHORT_ON_EVERY_TOOL } from "../../core/hook-rules.ts";
import type { Seat, SeatState, Stand } from "../../core/hook-seats.ts";
import type { Trigger } from "../../core/trigger.ts";
import type { Speech, Word } from "../../words/index.ts";
import { placeSaid } from "./places.ts";

const EVENT_WORD: Record<HookEvent, Word> = {
  start: "agentHookEventStart",
  prompt: "agentHookEventPrompt",
  "before-tool": "agentHookEventBeforeTool",
  "after-tool": "agentHookEventAfterTool",
  stop: "agentHookEventStop",
};

export const eventNamed = (event: HookEvent, { t }: Speech): string => t(EVENT_WORD[event]);

const TOOLS_WORD: Record<HookTools, Word> = {
  any: "agentHookToolsAny",
  shell: "agentHookToolsShell",
  write: "agentHookToolsWrite",
  mcp: "agentHookToolsMcp",
};

/** A family of tools by its name, or as it comes when Tisty has added another. */
export const toolsNamed = (family: string | undefined, { t }: Speech): string =>
  family && family in TOOLS_WORD ? t(TOOLS_WORD[family as HookTools]) : (family ?? "");

/** When a hook runs, in one line. */
export const triggerSaid = (
  { event, tools, timeoutSeconds, agents }: Trigger,
  words: Speech,
): string =>
  [
    eventNamed(event, words),
    ...(onTools(event) ? [toolsNamed(tools, words)] : []),
    words.fill("agentHookSeconds", String(timeoutSeconds)),
    agents.map(hookAgentNamed).join(", "),
  ]
    .filter(Boolean)
    .join(" · ");

const SEAT_WORD: Record<Exclude<SeatState, "waiting" | "registered" | "no-program" | "misread">, Word> = {
  changed: "agentHookChanged",
  paused: "agentHookPaused",
  broken: "agentHookScriptGone",
  unfit: "agentHookUnfit",
  away: "agentHookAway",
  "distro-missing": "agentHookDistroGone",
};

/** How it stands there, never as registered where no assistant runs it. */
export function seatSaid(
  { state, distro, stands }: Seat,
  { name, misread }: Hook,
  { missed, lacksProgram }: { readonly missed: readonly Stand[]; readonly lacksProgram: boolean },
  { t, fill }: Speech,
): string {
  if (state === "waiting" && !distro && lacksProgram) return fill("agentHookProgramLacking", endingOf(name));
  const waiting = t(distro ? "agentHookDistroWaiting" : "agentHookWaiting");
  if (state === "no-program") return fill("agentHookProgramGone", endingOf(name));
  if (state === "misread") return fill("agentHookMisread", misread ?? "");
  if (state === "waiting") return waiting;
  if (state !== "registered") return t(SEAT_WORD[state]);
  if (!stands.some((one) => one.state === "there")) return waiting;
  return missed.length > 0
    ? fill("agentHookRegisteredBut", missed.map((one) => one.name).join(", "))
    : t("agentHookRegistered");
}

const STANDS_WORD: Record<Exclude<Stand["state"], "told" | "override">, Word> = {
  there: "agentHookAgentOk",
  missing: "agentHookAgentMissing",
  "no-moment": "agentHookAgentNoMoment",
  "no-folder": "agentHookAgentNoFolder",
};

const OVERRIDE_WORD: Record<Override["why"], Word> = {
  settings: "hooksShadowSettings",
  legacy: "hooksShadowLegacy",
  emptied: "hooksShadowEmptied",
  unread: "hooksShadowUnread",
};

export const standsSaid = ({ state, said, override }: Stand, { t, fill }: Speech): string => {
  if (override) return fill(OVERRIDE_WORD[override.why], override.moment);
  return state === "told" || state === "override" ? said : t(STANDS_WORD[state]);
};

export const warningsOf = ({ trigger }: Hook, { fill }: Speech): string[] =>
  trigger && isShort(trigger) ? [fill("agentHookShortOnEveryTool", String(SHORT_ON_EVERY_TOOL))] : [];

function endedSaid(code: number | null, event: HookEvent, { t, fill }: Speech): string {
  const said = String(code ?? "?");
  if (event === "stop")
    return code === 2 ? t("agentHookTriedHandBack") : fill("agentHookTriedEnds", said);
  return event === "before-tool" && code === 2
    ? t("agentHookTriedBlock")
    : fill("agentHookTriedPass", said);
}

export function triedSaid(
  { needs, timedOut, code }: Tried,
  event: HookEvent,
  distro: Distro | null,
  words: Speech,
): string {
  if (needs && distro) return words.fill("agentHookTriedMissingWsl", needs, distro.name);
  if (needs) return words.fill("agentHookTriedMissing", needs);
  return timedOut ? words.t("agentHookTriedLate") : endedSaid(code, event, words);
}

const ORIGINAL_WORD: Readonly<Record<HookEntry["state"], Word | null>> = {
  waiting: null,
  offer: "agentHookOriginalTwice",
  taken: "agentHookOriginalTaken",
  "left-out": "agentHookOriginalTaken",
  "script-changed": "agentOriginalScript",
  speaks: "agentHookOriginalSpeaks",
  beside: "agentHookOriginalBeside",
  changed: "agentHookOriginalChangedSince",
  twice: "agentHookOriginalMany",
  "other-moment": "agentHookOriginalOtherMoment",
  link: "agentHookOriginalLinked",
};

export function originalSaid({ agent, path, state }: HookEntry, { fill }: Speech): string | null {
  const word = ORIGINAL_WORD[state];
  return word ? fill(word, hookAgentNamed(agent), placeSaid(path)) : null;
}
