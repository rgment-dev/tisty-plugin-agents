import type { AgentWhom } from "tisty-api";
import type { NewHook, NewSkill } from "./folder.ts";
import { unfronted } from "./front.ts";
import type { Row } from "./held.ts";
import type { Trigger } from "./trigger.ts";

const ALL = "global";

interface Rules {
  /** The file of rules the assistant reads by itself, or null when it reads none. */
  readonly main: string | null;
  /** What the next ones are called, for one that reads a folder of them too. */
  readonly more?: (at: string) => string;
}

const RULES: Readonly<Record<string, Rules>> = {
  [ALL]: { main: "rule.md", more: (at) => `rule${at}.md` },
  claude: { main: "CLAUDE.md", more: (at) => `rules/rule${at}.md` },
  codex: { main: "AGENTS.md" },
  copilot: {
    main: "copilot-instructions.md",
    more: (at) => `instructions/rule${at}.instructions.md`,
  },
  gemini: { main: "tisty-rules.md" },
  dsh: { main: "AGENTS.md" },
};
/** Whether that assistant reads a file of rules. Cursor keeps its own in its settings. */
export const hasRules = (level: string): boolean => level in RULES;
const MOST_NAMES = 999;
/** What the mark of a document only for this computer says. Tisty puts its name in. */
export const HERE = "on-{computer}";
/** The skills of the folder several assistants read are kept as those of the first of them. */
const SHARED_LEVEL = "codex";
const SKILL_FILE = "SKILL.md";

export const levelOf = (to: string): string => (to === "shared" ? SHARED_LEVEL : to);
const lower = (said: string): string => said.toLowerCase();

/** The header that makes a document one of an assistant: its address, and what it says of it. */
export const headed = (agent: readonly string[], title: string, more = ""): string =>
  `---\nagent: ${agent.length > 1 ? `[${agent.join(", ")}]` : agent.join("")}\ntitle: ${title}\n${more}---\n`;
const topped = (address: string, title: string, everyone: boolean, more = ""): string =>
  headed(everyone ? [address] : [address, HERE], title, more);

/** The name a new rule for all the computers takes, or null when that assistant has no room for one more. */
export function ruleNamed(level: string, rows: readonly Row[]): string | null {
  const rules = RULES[level];
  if (!rules?.main) return null;
  const { main, more } = rules;
  const isShared = level === ALL || !more;
  const taken = new Set(
    rows
      .filter((one) => one.kind === "rule" && one.level === level && (one.everyone || !isShared))
      .map(({ name }) => lower(name)),
  );
  const isFree = (name: string) => !taken.has(lower(name));
  if (isFree(main)) return main;
  if (!more) return null;
  for (let at = 1; at <= MOST_NAMES; at += 1) {
    const name = more(at === 1 ? "" : `-${at}`);
    if (isFree(name)) return name;
  }
  return null;
}

const ruleTop = (level: string, name: string): string =>
  topped(`${level}/rule/${name}`, `${level} · ${name}`, true);

/** A new empty rule, or null when that assistant has no room for one more. */
export function newRuleText(level: string, rows: readonly Row[]): string | null {
  const name = ruleNamed(level, rows);
  return name && ruleTop(level, name);
}

const YAML_WORDS: readonly string[] = ["y", "n", "yes", "no", "true", "false", "on", "off", "null"];
const YAML_MARKS = /[:#"'\\[\]{}&*!|>%@`]/;

const scalar = (said: string): string => {
  const flat = said.trim().split(/\s+/).join(" ");
  const isPlain =
    /^\p{Alphabetic}/u.test(flat) && !YAML_WORDS.includes(lower(flat)) && !YAML_MARKS.test(flat);
  return isPlain ? flat : `'${flat.split("'").join("''")}'`;
};

const isSkill = (name: string) => (one: Row) =>
  one.kind === "skill" && one.skill !== null && lower(one.skill) === lower(name);

/** One is there already, so there is nothing to ask the person. */
export class Taken extends Error {
  readonly kind: "rule" | "skill" | "hook";

  constructor(kind: Taken["kind"], name: string) {
    super(name);
    this.kind = kind;
  }
}

/** A new skill, or null when one of the rows it would be beside is called so. */
export function newSkillText(
  { name, about, to }: NewSkill,
  everyone: boolean,
  rows: readonly Row[],
): string | null {
  if (rows.some(isSkill(name))) return null;
  const level = levelOf(to);
  const file = `${name}/${SKILL_FILE}`;
  const top = topped(`${level}/skill/${file}`, `${level} · ${file}`, everyone);
  return `${top}---\nname: ${scalar(name)}\ndescription: ${scalar(about)}\n---\n`;
}

// Each lets every call through, so that nobody starts from an empty page.
const STARTS: ReadonlyMap<string, string> = new Map([
  ["sh", "#!/bin/sh\nexit 0\n"],
  ["py", "import sys\n\nsys.exit(0)\n"],
  ["js", "process.exit(0);\n"],
  ["ps1", "exit 0\n"],
]);

/** The header of a hook, with what else tells how its file is written. */
export const hookTop = (name: string, { event, tools, timeoutSeconds, agents }: Trigger, marks: readonly string[]): string =>
  headed(
    [`${ALL}/hook/${name}`, ...marks],
    name,
    [
      `hook-event: ${event}`,
      `hook-tools: ${tools}`,
      `hook-timeout: ${timeoutSeconds}`,
      `hook-agents: [${agents.join(", ")}]`,
      "",
    ].join("\n"),
  );

export const isHookNamed = (name: string, rows: readonly Row[]): boolean =>
  rows.some((one) => one.kind === "hook" && lower(one.name) === lower(name));

/** A new hook, or null when one is called so. */
export function newHookText(asked: NewHook, rows: readonly Row[]): string | null {
  const { name, everyone } = asked;
  const kind = name.slice(name.lastIndexOf(".") + 1);
  if (isHookNamed(name, rows)) return null;
  const top = hookTop(name, asked, everyone ? [] : [HERE]);
  return `${top}\`\`\`${kind}\n${STARTS.get(kind) ?? ""}\`\`\`\n`;
}

/** Where a rule for every assistant is copied: at the end of a document, or in a new one. */
export type CopyInto =
  | { readonly doc: string; readonly text: string }
  | { readonly doc: null; readonly text: string };

const wordsOf = (body: string): string => unfronted(body).split("\r\n").join("\n");

const holds = (words: string, text: string): boolean => {
  const all = words.trimEnd();
  for (let at = all.indexOf(text); at >= 0; at = all.indexOf(text, at + 1)) {
    const end = at + text.length;
    if ((at === 0 || all.startsWith("\n\n", at - 2)) && (end === all.length || all.startsWith("\n\n", end)))
      return true;
  }
  return false;
};

/** Why a rule is not copied: it says nothing, the other one says it already, or that assistant has a file nobody brought. */
export class NotCopied extends Error {
  readonly why: "empty" | "there" | "outside";
  readonly to: string;

  constructor(why: NotCopied["why"], to: string) {
    super(why);
    this.why = why;
    this.to = to;
  }
}

/** The rule of that assistant a copy goes to, the one of this computer before the one for all, or null when there is none. */
export function copiedTo(to: string, rows: readonly Row[]): string | null {
  const main = RULES[to]?.main;
  const all = rows.filter((one) => one.kind === "rule" && one.level === to && one.name === main);
  return (all.find((one) => !one.everyone) ?? all[0])?.id ?? null;
}

/** What copying it there would write, or null when that assistant has no room for it. */
export function copyOf(
  body: string,
  to: string,
  rows: readonly Row[],
  into: { readonly doc: string; readonly body: string } | null,
): CopyInto | NotCopied | null {
  const text = wordsOf(body).trim();
  if (!text) return new NotCopied("empty", to);
  if (into) return holds(wordsOf(into.body), text) ? new NotCopied("there", to) : { doc: into.doc, text };
  const top = newRuleText(to, rows);
  return top === null ? null : { doc: null, text: `${top}${text}\n` };
}

export interface Moved {
  readonly id: string;
  readonly address: string;
}

/** As many documents as Tisty changes at once. */
export const MOST_MOVED = 200;

/** A skill goes whole or not at all, and that one has more files than Tisty changes at once. */
export class TooMany extends Error {}

const skillOf = ({ kind, skill, name }: Row): string | null => (kind === "skill" ? lower(skill ?? name) : null);

/**
 * Every file of those skills that are not for them yet, and what each would be for: as many whole skills as Tisty changes
 * at once. Throws when another skill has the name of one, or when the only ones left are too big.
 */
export function skillsMoved(
  ids: readonly string[],
  to: AgentWhom,
  rows: readonly Row[],
): readonly Moved[] {
  const moved = new Map<string, Moved>();
  let tooMany: string | null = null;
  for (const id of ids) {
    const head = rows.find((one) => one.id === id);
    const skill = head && skillOf(head);
    if (!head || skill === null || head.level === to) continue;
    const called = head.skill ?? head.name;
    const files = rows.filter((one) => one.everyone === head.everyone && skillOf(one) === skill);
    if (files.some((one) => one.level !== head.level)) throw new Taken("skill", called);
    if (moved.size + files.length > MOST_MOVED) {
      tooMany ??= called;
      continue;
    }
    for (const { id: doc, name } of files) moved.set(doc, { id: doc, address: `${levelOf(to)}/skill/${name}` });
  }
  if (moved.size === 0 && tooMany !== null) throw new TooMany(tooMany);
  return [...moved.values()];
}
