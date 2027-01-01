import type { AgentRow, AgentWhom } from "tisty-api";
import type { NewHook, NewSkill } from "./folder.ts";
import { unfronted } from "./front.ts";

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
const MOST_NAMES = 999;
/** What the mark of a document only for this computer says. Tisty puts its name in. */
export const HERE = "on-{computer}";
/** The skills of the folder several assistants read are kept as those of the first of them. */
const SHARED_LEVEL = "codex";
const SKILL_FILE = "SKILL.md";

const levelOf = (to: AgentWhom): string => (to === "shared" ? SHARED_LEVEL : to);
const lower = (said: string): string => said.toLowerCase();

const topped = (address: string, title: string, everyone: boolean, more = ""): string =>
  `---\nagent: ${everyone ? address : `[${address}, ${HERE}]`}\ntitle: ${title}\n${more}---\n`;

/** The name a new rule for all the computers takes, or null when that assistant has no room for one more. */
export function ruleNamed(level: string, rows: readonly AgentRow[]): string | null {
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

/** A new empty rule, or null when it is for Tisty to say why there cannot be one. */
export function newRuleText(level: string, rows: readonly AgentRow[]): string | null {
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

const isSkill = (name: string) => (one: AgentRow) =>
  one.kind === "skill" && one.skill !== null && lower(one.skill) === lower(name);

/** One of that name is there already, so there is nothing to ask the person. */
export class Taken extends Error {
  readonly kind: "skill" | "hook";

  constructor(kind: Taken["kind"], name: string) {
    super(name);
    this.kind = kind;
  }
}

/** A new skill, or null when one of the rows it would be beside is called so. */
export function newSkillText(
  { name, about, to }: NewSkill,
  everyone: boolean,
  rows: readonly AgentRow[],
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

/** A new hook, or null when one is called so. */
export function newHookText(asked: NewHook, rows: readonly AgentRow[]): string | null {
  const { name, event, tools, timeoutSeconds, agents, everyone } = asked;
  const kind = name.slice(name.lastIndexOf(".") + 1);
  if (rows.some((one) => one.kind === "hook" && one.name === name)) return null;
  const trigger = [
    `hook-event: ${event}`,
    `hook-tools: ${tools}`,
    `hook-timeout: ${timeoutSeconds}`,
    `hook-agents: [${agents.join(", ")}]`,
    "",
  ].join("\n");
  const top = topped(`${ALL}/hook/${name}`, name, everyone, trigger);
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

/** The rule of that assistant a copy goes to: its id, null when there is none, or undefined when this cannot tell which. */
export function copiedTo(to: string, rows: readonly AgentRow[]): string | null | undefined {
  const main = RULES[to]?.main;
  if (!main) return undefined;
  const all = rows.filter((one) => one.kind === "rule" && one.level === to && one.name === main);
  if (all.some((one) => !one.everyone)) return undefined;
  return all[0]?.id ?? null;
}

/** What copying it there would write, or null when it is for Tisty to say why not. */
export function copyOf(
  body: string,
  to: string,
  rows: readonly AgentRow[],
  into: { readonly doc: string; readonly body: string } | null,
): CopyInto | null {
  const text = wordsOf(body).trim();
  if (!text) return null;
  if (into) return holds(wordsOf(into.body), text) ? null : { doc: into.doc, text };
  const top = newRuleText(to, rows);
  return top === null ? null : { doc: null, text: `${top}${text}\n` };
}

export interface Moved {
  readonly id: string;
  readonly address: string;
}

const MOST_MOVED = 50;

/**
 * Every file of those skills, and what each would be for. Null for one of a computer alone, which also changes folder,
 * for one whose name another has, and for more than Tisty changes at once.
 */
export function skillsMoved(
  ids: readonly string[],
  to: AgentWhom,
  rows: readonly AgentRow[],
): readonly Moved[] | null {
  const level = levelOf(to);
  const moved = new Map<string, Moved>();
  for (const id of ids) {
    const head = rows.find((one) => one.id === id);
    if (!head?.everyone || head.kind !== "skill" || head.skill === null) return null;
    const files = rows.filter((one) => one.everyone && isSkill(head.skill ?? "")(one));
    if (files.some((one) => one.level !== head.level)) return null;
    for (const { id: doc, name } of files) moved.set(doc, { id: doc, address: `${level}/skill/${name}` });
  }
  return moved.size > 0 && moved.size <= MOST_MOVED ? [...moved.values()] : null;
}
