import type { AgentRow, AgentWhom, PlaceCard } from "tisty-api";
import { assistantNamed } from "./assistants.ts";
import { skillPlaces } from "./links.ts";
import { heads } from "./skill-folders.ts";
import { SYNCED_PLACES } from "./suggested.ts";

/** A folder a skill is copied to, and what happens to that copy. */
export interface SkillCopy {
  readonly folder: string;
  readonly readers: readonly string[];
  readonly change: "add" | "keep" | "leave";
}

/** A skill of the shared folder, which Claude does not read. */
export interface ShortSkill {
  readonly id: string;
  readonly name: string;
  readonly readers: readonly string[];
}

const SHARED = "agents";
const READ_SHARED = ["codex", "copilot", "gemini", "cursor", "dsh"];
const READER: Readonly<Record<string, string>> = {
  kiro: "Kiro",
  cline: "Cline",
  antigravity: "Antigravity",
  "antigravity-skills": "Antigravity",
  "antigravity-own": "Antigravity",
};

/** The folders Tisty may write in on this computer. */
export const written = (places: readonly PlaceCard[]): ReadonlyMap<string, PlaceCard> =>
  new Map(places.filter(({ state, uses }) => state === "ready" && uses.includes("out")).map((one) => [one.place, one]));

/** Who reads what is there, of those on this computer. */
export const readersIn = (place: string, here: ReadonlyMap<string, PlaceCard>): readonly string[] =>
  place === SHARED
    ? READ_SHARED.filter((one) => here.has(one)).map(assistantNamed)
    : [READER[place] ?? assistantNamed(place)];

/** Where the folder is by default. Of one the person keeps elsewhere, Tisty only tells its name. */
export const folderOf = ({ place, title }: PlaceCard): string => {
  const at = SYNCED_PLACES.find((one) => one.place === place)?.at ?? title;
  const usual = at.replace(/^\{env:\w+\|(\{home\}[^}]*)\}/, "$1");
  return usual.endsWith(`/${title}`) ? usual : title;
};

/** The folders a skill would be in if it were for someone else, and the ones it would leave. */
export function copiesOfSkill(
  places: readonly PlaceCard[],
  name: string,
  to: AgentWhom,
  from?: AgentWhom,
): readonly SkillCopy[] {
  const here = written(places);
  const before = from ? skillPlaces(from) : [];
  const after = skillPlaces(to);
  const copy = (place: string, change: SkillCopy["change"]): readonly SkillCopy[] => {
    const one = here.get(place);
    return one ? [{ folder: `${folderOf(one)}/skills/${name}`, readers: readersIn(place, here), change }] : [];
  };
  return [
    ...after.flatMap((place) => copy(place, before.includes(place) ? "keep" : "add")),
    ...before.filter((place) => !after.includes(place)).flatMap((place) => copy(place, "leave")),
  ];
}

/** The skills for every computer that Claude does not get, when it is used here. `rows` are the ones that reach this computer. */
export function shortOfClaude(rows: readonly AgentRow[], places: readonly PlaceCard[]): readonly ShortSkill[] {
  const here = written(places);
  if (!here.has("claude")) return [];
  const skills = rows.flatMap((row) => (row.skill === null ? [] : [{ ...row, skill: row.skill }]));
  const given = new Set(skills.filter(({ level }) => level === "claude").map(({ skill }) => skill.toLowerCase()));
  const readers = here.has(SHARED) ? readersIn(SHARED, here) : [];
  const short = new Map<string, ShortSkill>();
  for (const row of skills) {
    const name = row.skill.toLowerCase();
    if (!row.everyone || row.level !== "shared" || !heads(row, name) || given.has(name) || short.has(name)) continue;
    short.set(name, { id: row.id, name: row.skill, readers });
  }
  return [...short.values()];
}
