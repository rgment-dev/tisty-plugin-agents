import type {
  Activity,
  DocListed,
  FolderCard,
  SectionState,
  TreeAdd,
  TreeRow,
} from "tisty-api";
import { assistantNamed, byRank } from "./assistants.ts";
import { hasRules } from "./founded.ts";
import type { Row } from "./held.ts";
import { warnedOf } from "./hook-figures.ts";
import { missedBy, runsNowhere, type Seat, type SeatState } from "./hook-seats.ts";
import { heads, skillsIn } from "./skill-folders.ts";
import type { Stance } from "./stance.ts";

export interface SeenHook {
  readonly row: Pick<Row, "id" | "everyone">;
  /** Where it is, null when that could not be read, or none while the person does not let it be known. */
  readonly seats?: readonly Seat[] | null;
  /** How long each call of it has. */
  readonly seconds: number | null;
  /** How it has run since its last change, when Tisty tells. */
  readonly counted?: Activity;
}

export interface Seen {
  readonly state: Stance;
  /** How what Tisty has of its own for the assistants stands, or null when that is not told. */
  readonly own: SectionState | null;
  readonly rows: readonly Row[];
  readonly hooks: readonly SeenHook[];
  readonly folders: readonly FolderCard[];
  /** Those under AGENTS neither archived nor a page of another. */
  readonly docs: readonly DocListed[];
  /** This computer's folder, when Tisty says which one it is. */
  readonly home: string | null;
  readonly makes: Makes;
  /** Whether a row may open a page of Tisty. */
  readonly opens: boolean;
  /** Whether a row may offer the files the assistants already have. */
  readonly brings: boolean;
  /** How many skills for all some assistant does not get, but for the ones left so. */
  readonly short: number;
  /** The skills nobody used in a month. */
  readonly idle: readonly Row[];
  /** Whether those go first, apart from the rest. */
  readonly idleFirst: boolean;
  /** The folders whose memories have not been brought. */
  readonly memories: readonly string[];
  /** What the group of the rules for every assistant is called. */
  readonly forAll: string;
}

export interface Makes {
  readonly rules: boolean;
  readonly skills: boolean;
  readonly hooks: boolean;
}

/** As much as Tisty takes at once, as `sdk/rules.json` says. */
export const MOST_ROWS = 5000;
export const MOST_BYTES = 512 * 1024;
export const MOST_LEVELS = 6;
const LONGEST_NAME = 100;
const ALL = "global";

const named = (level: string, forAll: string): string =>
  level === ALL ? forAll : assistantNamed(level);

const lined = (name: string): string =>
  [...name.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").trim()]
    .slice(0, LONGEST_NAME)
    .join("")
    .trim();

const noteOf = (level: string) => {
  if (level === ALL) return { id: "all" };
  return level === "shared" ? { id: "shared" } : { id: "only", name: assistantNamed(level) };
};

interface SkillGroup {
  readonly name: string;
  readonly docs: readonly Row[];
}

const skillGroups = (rows: readonly Row[], docs: readonly DocListed[]): SkillGroup[] => {
  const folders = new Map(docs.map((one) => [one.id, one.folder]));
  const skills = skillsIn(rows);
  const groups = new Map<string, { name: string; docs: Row[] }>();
  for (const row of rows) {
    const skill = skills.get(row.id) ?? row.name;
    const key = `${folders.get(row.id) ?? ""}:${row.level}:${skill}`;
    const last = skill.split("/").pop() ?? skill;
    const group = groups.get(key) ?? { name: last, docs: [] };
    if (heads(row, skill)) {
      group.docs.unshift(row);
      group.name = row.label === row.skill ? last : row.label;
    } else group.docs.push(row);
    groups.set(key, group);
  }
  return [...groups.values()];
};

const skillRow = ({ name, docs }: SkillGroup): TreeRow => {
  if (docs.length === 1)
    return { kind: "doc", id: docs[0].id, icon: "puzzle", note: noteOf(docs[0].level) };
  return {
    kind: "group",
    name: lined(name),
    note: noteOf(docs[0].level),
    rows: docs.map((row) => ({ kind: "doc", id: row.id })),
  };
};

const skillRows = (rows: readonly Row[], docs: readonly DocListed[]): TreeRow[] =>
  skillGroups(rows, docs).map(skillRow);

const ruleRows = (rows: readonly Row[], forAll: string): TreeRow[] => {
  const levels = [...new Set(rows.map((one) => one.level))].sort(byRank);
  return levels.map((level) => ({
    kind: "group" as const,
    name: lined(named(level, forAll)),
    rows: rows.filter((one) => one.level === level).map((one) => ({ kind: "doc", id: one.id })),
  }));
};

const ruleChoices = ({ state, forAll }: Seen, rules: readonly Row[]) => {
  const paused = state.agents.filter((one) => !one.on).map((one) => one.id);
  const found = state.agents.map((one) => one.id).filter(hasRules);
  const levels = [...new Set([ALL, ...found, ...rules.map((one) => one.level)])]
    .filter((one) => !paused.includes(one))
    .sort(byRank);
  return levels.map((level) => ({ name: lined(named(level, forAll)), value: level }));
};

const RESTS: readonly SeatState[] = ["paused", "unfit", "misread", "away", "distro-missing"];
const FAILS: readonly SeatState[] = ["broken", "no-program"];

export function hookState({ seats, seconds, counted }: SeenHook): string | null {
  if (!seats) return seats === null ? "hook-failed" : null;
  const [here, ...others] = seats;
  if (RESTS.includes(here.state)) return "hook-off";
  const there = [here, ...others.filter((one) => one.state !== "distro-missing")];
  if (there.some((one) => FAILS.includes(one.state))) return "hook-failed";
  if (there.some((one) => one.state !== "registered")) return "hook-waits";
  if (there.every(runsNowhere)) return "hook-off";
  if (there.some((one) => !runsNowhere(one) && missedBy(one).length > 0)) return "hook-failed";
  return counted && warnedOf(counted, seconds ?? 0) ? "hook-warns" : "hook-on";
}

const weight = (rows: readonly TreeRow[]): number =>
  new TextEncoder().encode(JSON.stringify(rows)).length;

const cut = (rows: readonly TreeRow[], left: { rows: number }): TreeRow[] => {
  const kept: TreeRow[] = [];
  for (const row of rows) {
    if (left.rows === 0) break;
    left.rows -= 1;
    kept.push(row.rows ? { ...row, rows: cut(row.rows, left) } : row);
  }
  return kept;
};

/** As many rows as Tisty takes at once: it draws the documents left out after them. */
export const fitting = (rows: readonly TreeRow[], most = MOST_ROWS): TreeRow[] => {
  const kept = cut(rows, { rows: most });
  return most <= 1 || weight(kept) <= MOST_BYTES ? kept : fitting(rows, Math.floor(most / 2));
};

const section = (id: string, rows: readonly TreeRow[], add?: TreeAdd): TreeRow[] =>
  rows.length > 0 || add ? [{ kind: "section", id, ...(add && { add }), rows }] : [];

const hookRows = (hooks: readonly SeenHook[]): TreeRow[] =>
  hooks.map((one) => {
    const state = hookState(one);
    return { kind: "doc", id: one.row.id, ...(state !== null && { state }) };
  });

const OWN = { on: "own-on", asks: "own-asks", off: "own-off" } as const;

const counted = (id: string, many: number, note = "count"): TreeRow[] =>
  many > 0 ? [{ kind: "action", id, note: { id: note, name: String(many) } }] : [];

/** The skills of this computer, under how many nobody used. */
const ownSkills = ({ docs, idle, idleFirst }: Seen, skills: readonly Row[]): TreeRow[] => {
  const unused = new Set(idle.map((one) => one.id));
  const groups = skillGroups(skills, docs);
  const isIdle = (one: SkillGroup) => idleFirst && one.docs.some(({ id }) => unused.has(id));
  return [
    ...counted("skills-idle", idle.length, idleFirst ? "count-first" : "count"),
    ...(idleFirst ? section("skills-idle", groups.filter(isIdle).map(skillRow)) : []),
    ...groups.filter((one) => !isIdle(one)).map(skillRow),
  ];
};

const everyones = (seen: Seen): TreeRow[] => {
  const { rows, docs, hooks, makes, forAll, opens, short, own } = seen;
  const shared = rows.filter((one) => one.everyone);
  const skills = shared.filter((one) => one.kind === "skill");
  const rules = shared.filter((one) => one.kind === "rule");
  return [
    ...section(
      "skills",
      [
        ...skillRows(skills, docs),
        ...(opens && skills.length > 0 ? counted("skills-short", short) : []),
      ],
      makes.skills ? { action: "skill-new" } : undefined,
    ),
    ...section(
      "rules",
      ruleRows(rules, forAll),
      makes.rules ? { action: "rule-new", choices: ruleChoices(seen, rules) } : undefined,
    ),
    ...section(
      "hooks",
      hookRows(hooks.filter(({ row }) => row.everyone)),
      makes.hooks ? { action: "hook-new" } : undefined,
    ),
    ...section(
      "tisty",
      opens ? [{ kind: "action", id: "tisty-own", ...(own && { state: OWN[own] }) }] : [],
    ),
  ];
};

const insideOf = (folders: readonly FolderCard[], top: string): ReadonlySet<string> => {
  const inside = new Set([top]);
  for (let before = 0; before !== inside.size; ) {
    before = inside.size;
    for (const one of folders) if (one.parent && inside.has(one.parent)) inside.add(one.id);
  }
  return inside;
};

const KINDS = [
  ["rule", "rules"],
  ["skill", "skills"],
  ["memory", "memory"],
  ["hook", "hooks"],
] as const;

/** What a folder holds, a section for each kind. Null with one kind alone, or with a document of none. */
const kindsOf = (docs: readonly DocListed[], own: ReadonlyMap<string, Row>): TreeRow[] | null => {
  const rows = docs.flatMap((one) => own.get(one.id) ?? []);
  const kinds = KINDS.filter(([kind]) => rows.some((one) => one.kind === kind));
  if (kinds.length < 2 || rows.length < docs.length) return null;
  return kinds.flatMap(([kind, id]) => {
    const of = rows.filter((one) => one.kind === kind);
    return section(
      id,
      kind === "skill" ? skillRows(of, docs) : of.map((one) => ({ kind: "doc", id: one.id })),
    );
  });
};

const levelsOf = (rows: readonly TreeRow[]): number =>
  Math.max(0, ...rows.map((one) => 1 + levelsOf(one.rows ?? [])));

/** What goes under the sections for all, wherever its document is: no other row may name it again. */
const forEveryone = (rows: readonly Row[]): ReadonlySet<string> =>
  new Set(rows.filter((one) => one.everyone && one.kind !== "memory").map((one) => one.id));

/** A folder with what it holds by kind, or null where Tisty draws it by itself: the same, or past the levels it takes. */
const folderRow = (
  id: string,
  seen: Seen,
  drawn: ReadonlySet<string>,
  level: number,
): TreeRow | null => {
  const fits = (rows: readonly TreeRow[]) => level + levelsOf(rows) <= MOST_LEVELS;
  const own = new Map(seen.rows.map((one) => [one.id, one]));
  const kids = seen.folders
    .filter((one) => one.parent === id)
    .map((one) => ({ id: one.id, row: folderRow(one.id, seen, drawn, level + 1) }));
  const byKind = kindsOf(
    seen.docs.filter((one) => one.folder === id && !drawn.has(one.id)),
    own,
  );
  const kinds = byKind && fits(byKind) ? byKind : null;
  const waits: TreeRow[] =
    seen.brings && seen.memories.includes(id)
      ? [{ kind: "action", id: "import", note: { id: "memory-waiting" } }]
      : [];
  if (level >= MOST_LEVELS) return null;
  if (!kinds && waits.length === 0 && kids.every(({ row }) => !row)) return null;
  const under = kids.map((one): TreeRow => one.row ?? { kind: "folder", id: one.id, rows: [] });
  return { kind: "folder", id, rows: [...waits, ...under, ...(kinds ?? [])] };
};

/** The folders of the other computers, and the ones of the person, by kind as the rest. */
const others = (seen: Seen, global: string | undefined): TreeRow[] => {
  const { state, rows, folders, home } = seen;
  const drawn = forEveryone(rows);
  return folders
    .filter((one) => one.parent === state.folder && one.id !== global && one.id !== home)
    .flatMap((one) => folderRow(one.id, seen, drawn, 1) ?? []);
};

const homes = (seen: Seen): TreeRow[] => {
  const { rows, hooks, folders, docs: all, home, makes } = seen;
  if (!home) return [];
  const under = insideOf(folders, home);
  const shared = forEveryone(rows);
  const mineDocs = all.filter(
    (one) => one.folder && under.has(one.folder) && !shared.has(one.id),
  );
  const own = new Map(rows.map((one) => [one.id, one]));
  const isSkill = (one: DocListed) => own.get(one.id)?.kind === "skill";
  const held = new Set(mineDocs.map((one) => one.id));
  const skills = rows.filter((one) => one.kind === "skill" && held.has(one.id));
  const apart = new Set([
    ...shared,
    ...mineDocs.map((one) => one.id).filter((id) => ["skill", "hook"].includes(own.get(id)?.kind ?? "")),
  ]);
  const kids = folders.filter((one) => {
    if (one.parent !== home) return false;
    const inside = insideOf(folders, one.id);
    const docs = mineDocs.filter((doc) => doc.folder && inside.has(doc.folder));
    return docs.length === 0 || !docs.every(isSkill);
  });
  const loose = mineDocs.filter(
    (one) => one.folder === home && !isSkill(one) && own.get(one.id)?.kind !== "hook",
  );
  const rest: TreeRow[] = [
    ...kids.map(
      ({ id }): TreeRow => folderRow(id, seen, apart, 3) ?? { kind: "folder", id, rows: [] },
    ),
    ...(kids.length > 0 ? loose.map((one) => ({ kind: "doc" as const, id: one.id })) : []),
  ];
  const mine: TreeRow[] = [
    ...section(
      "skills",
      ownSkills(seen, skills),
      makes.skills ? { action: "skill-new-here" } : undefined,
    ),
    ...section("hooks", hookRows(hooks.filter(({ row }) => !row.everyone && held.has(row.id)))),
    ...section("rules-memory", rest),
  ];
  return mine.length > 0 ? [{ kind: "folder", id: home, rows: mine }] : [];
};

const GLOBAL_FOLDER = "Global";

/** What Tisty draws inside AGENTS; whatever no row names goes after them, as Tisty would draw it. */
export const treeOf = (seen: Seen): TreeRow[] => {
  const root = seen.state.folder;
  const global = seen.folders.find((one) => one.parent === root && one.name === GLOBAL_FOLDER);
  const shared = everyones(seen);
  const first: TreeRow[] = global ? [{ kind: "folder", id: global.id, rows: shared }] : shared;
  return fitting([...first, ...homes(seen), ...others(seen, global?.id)]);
};
