import { headed, HERE } from "./founded.ts";
import type { ToBring } from "./spots.ts";

/** Why a file did not become a document, when that can be told before Tisty is asked. */
export class NotBrought extends Error {
  readonly why: "secret" | "not-text" | "name";

  constructor(why: NotBrought["why"]) {
    super(why);
    this.why = why;
  }
}

const BOM = "\u{feff}";
const MARKDOWN = /\.(md|markdown|mdc)$/i;
const SHORTEST_FENCE = 3;
const UNFIT = /[\u0000-\u001f\u007f-\u009f\\:,[\]"'#]/;

const nameFits = (name: string): boolean =>
  name.trim() === name && !UNFIT.test(name) && name.split("/").every((one) => one !== "" && one !== "." && one !== "..");

const textOf = (bytes: Uint8Array): string => {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new NotBrought("not-text");
  }
};

/** How its lines end, as the header of a document says it: nothing for the usual way. */
const endingsOf = (text: string): readonly string[] => {
  const count = (what: string) => text.split(what).length - 1;
  const both = count("\r\n");
  if (count("\r") === 0) return [];
  return count("\r") === both && count("\n") === both ? ["crlf"] : ["as-is"];
};

const fenced = (text: string, name: string): string => {
  const leaf = name.slice(name.lastIndexOf("/") + 1);
  const ending = leaf.lastIndexOf(".") > 0 ? leaf.slice(leaf.lastIndexOf(".") + 1).toLowerCase() : "";
  const runs = [...text.matchAll(/^`+/gm)].map(([one]) => one.length + 1);
  const fence = "`".repeat(Math.max(SHORTEST_FENCE, ...runs));
  return `${fence}${/^[a-z0-9]+$/.test(ending) ? ending : "text"}\n${text}${text === "" || text.endsWith("\n") ? "" : "\n"}${fence}\n`;
};

/** The document of this computer that a file becomes, with what it takes to write that very file again. */
export function broughtText({ level, kind, name }: ToBring, bytes: Uint8Array): string {
  if (!nameFits(name)) throw new NotBrought("name");
  const whole = textOf(bytes);
  const text = whole.startsWith(BOM) ? whole.slice(BOM.length) : whole;
  const marks = [
    ...endingsOf(text),
    ...(text === whole ? [] : ["bom"]),
    ...(text === "" || text.endsWith("\n") ? [] : ["open-end"]),
    HERE,
  ];
  const top = headed([`${level}/${kind}/${name}`, ...marks], `${level} · ${name}`);
  return `${top}${MARKDOWN.test(name) ? text : fenced(text, name)}`;
}
