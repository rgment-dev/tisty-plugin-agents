import type { DocRead, FieldsRead } from "tisty-api";
import { ASSISTANTS, assistantNamed } from "./assistants.ts";
import { linesOf, unfronted } from "./front.ts";

const KINDS = ["rule", "skill", "memory", "hook"] as const;
export type Kind = (typeof KINDS)[number];

const FLAGS: readonly string[] = ["crlf", "as-is", "bom", "open-end"];
const ON = "on-";
const ALL = "global";
/** The skills of the folder several assistants read are kept as those of the first of them. */
const SHARED_LEVEL = "codex";
const SKILL_FILE = "skill.md";
const MARKDOWN = /\.(md|markdown|mdc)$/i;
const ADDRESS = /^([a-z0-9-]{1,40})\/([a-z]+)\/(.+)$/;
const ODD = /[\\:,[\]"'#\p{Cc}]/u;

/** What the file a document carries says at its own top, under the header of the document. */
export interface OwnHeader {
  readonly about: string | null;
  readonly fields: readonly { readonly name: string; readonly value: string }[];
  /** As it is written, where Tisty cannot read it. */
  readonly raw: string | null;
}

/** What a document of an assistant carries, as its header and its words say it. */
export interface Carried {
  readonly kind: Kind;
  /** Whom it is for: `global`, `shared` or one assistant. */
  readonly level: string;
  readonly name: string;
  /** What its `agent` field names it by, with no mark. */
  readonly address: string;
  readonly flags: readonly string[];
  /** Whether it is only for one computer. */
  readonly isMarked: boolean;
  readonly label: string;
  /** Whether what it carries is not Markdown. */
  readonly isCode: boolean;
  readonly own: OwnHeader;
  readonly print: string | null;
}

export const leafOf = (name: string): string => name.slice(name.lastIndexOf("/") + 1);
const isSkillFile = (kind: Kind, name: string): boolean =>
  kind === "skill" && name.includes("/") && leafOf(name).toLowerCase() === SKILL_FILE;

const isStep = (one: string): boolean => one !== "" && one !== "." && one !== "..";

export const listed = (said: FieldsRead[string] | undefined): readonly string[] => {
  if (said === undefined) return [];
  return Array.isArray(said) ? said.map(String) : [String(said)];
};

export const fieldOf = (fields: FieldsRead, name: string): FieldsRead[string] | undefined =>
  Object.entries(fields).find(([key]) => key.toLowerCase() === name)?.[1];

const plainly = (said: string): string =>
  said
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|~~|`)(.+?)\1/g, "$2")
    .replace(/(^|\s)([*_])(\S.*?)\2(?=\s|$)/g, "$1$3")
    .trim();

function headingIn(words: string): string | null {
  let fence: string | null = null;
  for (const line of words.split("\n")) {
    const mark = /^ {0,3}(```+|~~~+)/.exec(line)?.[1] ?? null;
    if (fence !== null) {
      if (mark?.startsWith(fence)) fence = null;
      continue;
    }
    fence = mark;
    const said = mark ? undefined : /^ {0,3}#{1,6}[ \t]+(.*?)[ \t]*#*[ \t]*$/.exec(line.trimEnd())?.[1];
    const plain = said && plainly(said);
    if (plain) return plain;
  }
  return null;
}

function ownIn(words: string, fields: FieldsRead | null, skipsName: boolean): OwnHeader {
  const lines = linesOf(words);
  if (!lines) return { about: null, fields: [], raw: null };
  const all = Object.entries(fields ?? {});
  if (all.length === 0) {
    const inner = lines.slice(1, -1).map((one) => one.replace(/\r$/, "")).join("\n");
    return { about: null, fields: [], raw: inner.trim() ? inner : null };
  }
  const isAbout = (key: string) => key.toLowerCase() === "description";
  const about = all.find(([key]) => isAbout(key))?.[1];
  return {
    about: (about !== undefined && listed(about).join(" ").trim()) || null,
    fields: all
      .filter(([key]) => !isAbout(key) && !(skipsName && key.toLowerCase() === "name"))
      .map(([name, said]) => ({ name, value: listed(said).join(", ") })),
    raw: null,
  };
}

interface Head extends Pick<Carried, "kind" | "level" | "name" | "address" | "flags" | "isMarked" | "isCode"> {
  /** What a skill calls itself in the file it opens with, or null for any other document. */
  readonly called: string | null;
}

/** What the headers of that document say it carries, or null for one that carries nothing of an assistant. */
export function headedIn({ fields, wordsFields }: Pick<DocRead, "fields" | "wordsFields">): Head | null {
  const [address = "", ...flags] = listed(fields ? fieldOf(fields, "agent") : undefined);
  const [, asked = "", made, name = ""] = ADDRESS.exec(address) ?? [];
  const kind = KINDS.find((one) => one === made);
  if (!kind || ODD.test(name) || name.trim() !== name || !name.split("/").every(isStep)) return null;
  const marks = flags.filter((one) => one.startsWith(ON));
  if (flags.some((one) => !FLAGS.includes(one) && !marks.includes(one)) || (kind === "hook" && asked !== ALL)) return null;
  const said = wordsFields ? listed(fieldOf(wordsFields, "name"))[0]?.trim() : undefined;
  return {
    kind,
    level: kind === "skill" && asked === SHARED_LEVEL ? "shared" : asked,
    name,
    address,
    flags: flags.filter((one) => !marks.includes(one)),
    isMarked: marks.length > 0,
    isCode: kind === "hook" || !MARKDOWN.test(name),
    called: isSkillFile(kind, name) ? plainly(said ?? "") || name.split("/")[0] : null,
  };
}

/** What that document carries, or null for one that carries nothing of an assistant. */
export function carriedIn({
  body,
  fields,
  wordsFields,
  print,
}: Pick<DocRead, "fields" | "wordsFields" | "print"> & { readonly body: string }): Carried | null {
  const head = headedIn({ fields, wordsFields });
  if (!head) return null;
  const { called, ...rest } = head;
  const words = unfronted(body);
  const heading = rest.isCode ? null : headingIn(unfronted(words));
  return {
    ...rest,
    label: called ?? heading ?? leafOf(rest.name),
    own: ownIn(words, wordsFields, called !== null),
    print,
  };
}

const LEVELS: readonly string[] = [ALL, "shared", ...ASSISTANTS.map(([id]) => id)];

/** Whether this version of the plugin knows whom it is for. */
export const isKnown = ({ level }: Pick<Carried, "level">): boolean => LEVELS.includes(level);

/** The assistant it is for, or null when it is for several. */
export const levelNamed = ({ level }: Pick<Carried, "level">): string | null =>
  level === ALL || level === "shared" ? null : assistantNamed(level);

/** How much the file of it weighs once it says what the document says, with what Tisty puts at its top. */
export function weightOf(body: string, flags: readonly string[], top = ""): number {
  const words = unfronted(body).replace(/\r\n/g, "\n");
  const ended = flags.includes("open-end") ? words.replace(/\n$/, "") : words;
  const all = top + ended;
  const said = flags.includes("crlf") ? all.replace(/\n/g, "\r\n") : all;
  return new TextEncoder().encode(said).length + (flags.includes("bom") ? 3 : 0);
}
