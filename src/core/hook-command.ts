import { leafOf } from "./carried.ts";

/** Why what a hook runs is not a script that could be brought. */
export type NoScript = "inline" | "variable" | "arguments" | "extension";

/** Where a script is, with no backslash: from the person's own folder, or the whole path when it says it. */
export interface ScriptAt {
  readonly path: string;
  readonly isFromHome: boolean;
}

/** More than one thing is run, or what it says or is told goes elsewhere. */
const JOINED = /[|;><`\n]|&&/;

function wordsIn(command: string): readonly string[] | null {
  if (JOINED.test(command)) return null;
  const words: string[] = [];
  let word: string | null = null;
  let quote: string | null = null;
  for (const one of command) {
    if (quote !== null) {
      if (one === quote) quote = null;
      else word += one;
    } else if (one === '"' || one === "'") {
      quote = one;
      word ??= "";
    } else if (!/\s/.test(one)) word = (word ?? "") + one;
    else if (word !== null) {
      words.push(word);
      word = null;
    }
  }
  if (quote !== null) return null;
  return word === null ? words : [...words, word];
}

const slashed = (said: string): string => said.replaceAll("\\", "/");
const endingOf = (said: string): string | null => /[^/]\.(ps1|sh|py|js)$/i.exec(slashed(said))?.[1]?.toLowerCase() ?? null;

const RUNNERS: Readonly<Record<string, string>> = {
  bash: "sh",
  sh: "sh",
  zsh: "sh",
  python: "py",
  python3: "py",
  py: "py",
  node: "js",
  pwsh: "ps1",
  powershell: "ps1",
};

/** What is left once PowerShell was told how to start, never what the script is given. */
function unflagged(words: readonly string[]): readonly string[] | NoScript {
  const [flag, ...rest] = words;
  const said = flag?.toLowerCase() ?? "";
  if (["-noprofile", "-nologo", "-noninteractive"].includes(said)) return unflagged(rest);
  if (said === "-executionpolicy") return rest.length > 0 ? unflagged(rest.slice(1)) : "inline";
  if (said === "-file") return rest;
  return said.startsWith("-") ? "arguments" : words;
}

const HOME = /^(?:~|\$HOME|\$\{HOME\}|%USERPROFILE%|\$env:USERPROFILE)\//;
// Nobody tells the plugin where the person's own folder is, and this is where each system has it.
const WINDOWS_HOME = /^[a-z]:\/users\/[^/]+\//i;
const OTHER_HOME = /^\/(?:home|users)\/[^/]+\/|^\/root\//i;
/** Git's shell, which runs the hooks of Claude on Windows, says `C:\` so. */
const DRIVE = /^\/([a-z])\//i;

function placedAt(said: string, isWindows: boolean): ScriptAt | NoScript {
  const path = slashed(said);
  const fromHome = path.replace(HOME, "");
  if (/[$%]/.test(fromHome) || (fromHome === path && path.includes("~"))) return "variable";
  if (fromHome !== path) return { path: fromHome, isFromHome: true };
  const whole = isWindows ? path.replace(DRIVE, "$1:/") : path;
  if (!(isWindows ? /^(?:[a-z]:\/|\/\/)/i : /^\//).test(whole)) return "variable";
  const within = whole.replace(isWindows ? WINDOWS_HOME : OTHER_HOME, "");
  return { path: within, isFromHome: within !== whole };
}

/** The script a command runs, when it runs one and nothing else. */
export function scriptOf(command: string, isWindows: boolean): ScriptAt | NoScript {
  const all = wordsIn(command);
  const [first, ...after] = (all?.[0] === "&" ? all.slice(1) : all) ?? [];
  if (first === undefined) return "inline";
  const kind = endingOf(first) ? null : RUNNERS[leafOf(slashed(first)).toLowerCase().replace(/\.exe$/, "")];
  if (kind === undefined) return "inline";
  const rest = kind === "ps1" ? unflagged(after) : after;
  if (typeof rest === "string") return rest;
  const [path, ...more] = kind === null ? [first, ...rest] : rest;
  if (path === undefined) return "inline";
  if (more.length > 0) return "arguments";
  const ending = endingOf(path);
  return ending === null || (kind !== null && kind !== ending) ? "extension" : placedAt(path, isWindows);
}
