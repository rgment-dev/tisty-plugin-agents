import { agentOf } from "./assistants.ts";

/**
 * What the person has of their own hooks in a folder of Factory Droid. It reads one file of them for each moment: what
 * Tisty adds to `hooks` leaves without effect what the others say.
 */
export interface DroidFiles {
  /** What `hooks.json` holds, or null while there is none. */
  readonly hooks: unknown;
  readonly settings: unknown;
  /** Whether `hooks/hooks.json`, the file of before, is there. */
  readonly isOld: boolean;
}

/** Why a hook put there would take away some of the person's own. */
export interface Override {
  readonly why: "settings" | "legacy" | "emptied" | "unread";
  readonly moment: string;
}

export const DROID = "factory";
export const isDroid = (agent: string): boolean => agentOf(agent) === DROID;

const OURS = /run-hook --name|\bhook factory\b|\bagents:\S+:factory\b/;

const at = (value: unknown, key: string): unknown => Object(value)[key];

const isForeign = (group: unknown): boolean => {
  const inner = at(group, "hooks");
  return (Array.isArray(inner) ? inner : [group]).some((run) => !OURS.test(JSON.stringify(run) ?? ""));
};

const isHeld = (listed: unknown): boolean => (Array.isArray(listed) ? listed.some(isForeign) : listed !== undefined);

/** What of the person's own would stop running, or null. `files` is null when they could not be read. */
export function overrideIn(files: DroidFiles | null, moment: string): Override | null {
  if (!files) return { why: "unread", moment };
  const { hooks, settings, isOld } = files;
  if (hooks === null && isOld) return { why: "legacy", moment };
  const listed = at(hooks, moment);
  if (Array.isArray(listed) && listed.length === 0) return { why: "emptied", moment };
  const theirs = at(at(settings, "hooks"), moment);
  return Array.isArray(theirs) && theirs.some(isForeign) && !isHeld(listed) ? { why: "settings", moment } : null;
}
