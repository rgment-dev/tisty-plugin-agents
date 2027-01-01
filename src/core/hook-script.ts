import type { Carried } from "./carried.ts";
import { unfronted } from "./front.ts";

const FENCE = /^(`{3,})[^\n]*\n/;

/** What is between the fences of a document that is only a script, or null when it is not one. */
function unfenced(words: string): string | null {
  const [opening, fence] = FENCE.exec(words) ?? [];
  if (!opening || !fence) return null;
  const rest = words.slice(opening.length).replace(/[\n\r \t]+$/, "");
  if (!rest.endsWith(fence)) return null;
  const inner = rest.slice(0, -fence.length);
  return inner === "" || inner.endsWith("\n") ? inner : null;
}

/** The script a hook runs, byte by byte as its file was, or null when its document does not hold one. */
export function scriptIn(body: string, { flags }: Pick<Carried, "flags">): string | null {
  const isAsIs = flags.includes("as-is");
  const words = unfronted(body).replace(/^\n+/, "");
  const script = unfenced(isAsIs ? words : words.replace(/\r\n/g, "\n"));
  if (script === null || script.trim() === "") return null;
  const ended = flags.includes("open-end") ? script.replace(/\n$/, "") : script;
  const said = flags.includes("crlf") ? ended.replace(/\n/g, "\r\n") : ended;
  return flags.includes("bom") ? `\ufeff${said}` : said;
}

const LINES_PYTHON_READS = 4;
const ENCODING = /coding[:=]\s*([A-Za-z0-9\-_.]+)/;

/**
 * The encoding a script of Python says it is in, when that is not the one Tisty writes it in: Python would refuse it each
 * time, `utf8` too. Null for any other script.
 */
export function misreadAs(name: string, script: string): string | null {
  if (!name.endsWith(".py")) return null;
  const top = script.split(/[\n\r]/, LINES_PYTHON_READS).filter((line) => line.trimStart().startsWith("#"));
  const named = top.flatMap((line) => ENCODING.exec(line)?.[1] ?? []);
  return named.find((one) => !/^utf-8(-.*)?$/.test(one.toLowerCase().replaceAll("_", "-"))) ?? null;
}
