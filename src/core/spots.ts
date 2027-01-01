import type { AgentKind, FileCard, FolderCard, PlaceCard } from "tisty-api";
import { assistantNamed } from "./assistants.ts";
import { levelOf } from "./founded.ts";
import type { Row } from "./held.ts";
import type { Mirrored } from "./mirrors.ts";
import { SYNCED_PLACES, type SuggestedPlace } from "./suggested.ts";

type Kind = Exclude<AgentKind, "hook">;

/** A file of an assistant, or a folder of them, where the person may keep what it reads. */
export interface Spot {
  readonly place: string;
  readonly at: string;
  readonly level: string;
  readonly kind: Kind;
  readonly endings?: readonly string[];
  /** Whether Tisty may have written in it where to read its files, and nothing else be there. */
  readonly led?: true;
}

export interface Seen {
  readonly spot: Spot;
  readonly files: readonly FileCard[];
}

/** A file that could be a document, and what it would be. */
export interface ToBring {
  readonly place: string;
  readonly file: string;
  readonly level: string;
  readonly kind: Kind;
  readonly name: string;
}

/** What is brought at once: a rule, a memory, or a skill with every file of its folder. */
export interface Offered {
  readonly key: string;
  readonly level: string;
  readonly kind: Kind;
  readonly name: string;
  readonly files: readonly ToBring[];
}

const MANIFEST = "manifest.json";
// The manifest is looked for too, since a folder with one belongs to a program.
const TEXTS = ["md", "json"];
const spot = (place: string, kind: Kind, at: string, endings?: readonly string[], level = place): Spot => ({
  place,
  at,
  level,
  kind,
  ...(endings && { endings }),
});

const SPOTS: readonly Spot[] = [
  spot("claude", "rule", "CLAUDE.md"),
  spot("claude", "rule", "rules", TEXTS),
  spot("claude", "memory", "projects", TEXTS),
  spot("claude", "skill", "skills"),
  spot("codex", "rule", "AGENTS.md"),
  spot("codex", "rule", "AGENTS.override.md"),
  spot("agents", "skill", "skills", undefined, "codex"),
  spot("copilot", "rule", "copilot-instructions.md"),
  spot("copilot", "rule", "instructions", TEXTS),
  spot("copilot", "skill", "skills"),
  { ...spot("gemini", "memory", "GEMINI.md"), led: true },
  spot("gemini", "skill", "skills"),
  spot("cursor", "skill", "skills"),
  spot("dsh", "rule", "AGENTS.md"),
];

const isOfAssistants = ({ place, distro }: PlaceCard): boolean =>
  distro === null && SPOTS.some((one) => one.place === place);
const isRead = ({ uses }: PlaceCard): boolean => uses.includes("read");

/** Where to look, of the folders the person lets be read. */
export const spotsIn = (places: readonly PlaceCard[], kinds?: readonly Kind[]): readonly Spot[] => {
  const readable = new Set(
    places.filter((one) => one.state === "ready" && isOfAssistants(one) && isRead(one)).map(({ place }) => place),
  );
  return SPOTS.filter(({ place, kind }) => readable.has(place) && (!kinds || kinds.includes(kind)));
};

/** The folders to ask the person to let be read: of the ones they gave, or all when they gave none. */
export function unreadIn(places: readonly PlaceCard[]): readonly SuggestedPlace[] {
  const given = places.filter(isOfAssistants);
  const shut = new Set(given.filter((one) => !isRead(one)).map(({ place }) => place));
  return SYNCED_PLACES.filter(({ place }) =>
    given.length > 0 ? shut.has(place) : SPOTS.some((one) => one.place === place),
  );
}

const SKILL_FILE = "skill.md";
const DEEPEST = 8;
const SKILL_DEPTH: Readonly<Record<string, number>> = { codex: 6, cursor: DEEPEST };
const LARGEST_BYTES = 500 * 1024;
const MOST_FILES = 2000;
const KEPT_BY_ASSISTANT = "synced";
const MEMORY_FOLDER = "memory";
const SETTINGS: readonly string[] = [
  "settings.json",
  "settings.local.json",
  "config.toml",
  "config.json",
  "hooks.json",
  "mcp.json",
  "mcp-config.json",
  ".claude.json",
  "keybindings.json",
];
const SECRET = /^(credentials\.json|auth\.json|id_rsa.*|id_ed25519.*|.*\.(pem|key|p12|pfx|env))$/;
const LEFT_BY_TISTY = /(\.before-tisty(-last|-folders)?|\.tmp)$|^tisty\.json$/;
// Tisty keeps these in step by itself, and no call says which files are its own.
const SKILLS_OF_TISTY: readonly string[] = [
  "tisty-bug",
  "tisty-consolidate",
  "tisty-daily",
  "tisty-define",
  "tisty-handoff",
  "tisty-idea",
  "tisty-report",
  "tisty-task",
];

interface Inside {
  readonly card: FileCard;
  readonly file: string;
  /** Its folders and its name, from the one that is looked in. */
  readonly steps: readonly string[];
}

const leafOf = ({ steps }: Inside): string => (steps.at(-1) ?? "").toLowerCase();
const folderOf = (steps: readonly string[]): string => steps.slice(0, -1).join("/").toLowerCase();

const inside = ({ spot: { at }, files }: Seen): readonly Inside[] =>
  files.flatMap((card) => {
    const file = card.of.file ?? "";
    const steps = file === at ? [card.name] : file.slice(at.length + 1).split("/");
    return steps.some((one) => one.startsWith(".")) || steps.length > DEEPEST + 1 ? [] : [{ card, file, steps }];
  });

const mayCome = (kind: Kind, one: Inside): boolean => {
  const leaf = leafOf(one);
  return (
    one.card.bytes <= LARGEST_BYTES &&
    !SECRET.test(leaf) &&
    !LEFT_BY_TISTY.test(leaf) &&
    !one.steps.slice(0, -1).includes("node_modules") &&
    (kind === "skill" || !SETTINGS.includes(leaf))
  );
};

/** The folder of the skill a file is of: the first one on the way to it with a file that heads it. */
const skillOf = (steps: readonly string[], heads: ReadonlySet<string>, level: string): string | null => {
  const deepest = Math.min(steps.length - 1, SKILL_DEPTH[level] ?? 1);
  for (let many = 1; many <= deepest; many += 1) {
    if (steps[many - 1].toLowerCase() === KEPT_BY_ASSISTANT) return null;
    const folder = steps.slice(0, many).join("/");
    if (heads.has(folder.toLowerCase())) return folder;
  }
  return null;
};

const skillsOf = (seen: Seen): readonly Offered[] => {
  const { place, level, kind } = seen.spot;
  const all = inside(seen);
  const heads = new Set(all.filter((one) => leafOf(one) === SKILL_FILE).map(({ steps }) => folderOf(steps)));
  const skills = new Map<string, ToBring[]>();
  for (const one of all) {
    const skill = skillOf(one.steps, heads, level);
    if (skill === null || SKILLS_OF_TISTY.includes(skill.toLowerCase()) || !mayCome(kind, one)) continue;
    const file = { place, file: one.file, level, kind, name: one.steps.join("/") };
    const isHead = one.steps.length === skill.split("/").length + 1 && leafOf(one) === SKILL_FILE;
    const rest = skills.get(skill) ?? [];
    skills.set(skill, isHead ? [file, ...rest] : [...rest, file]);
  }
  return [...skills].map(([name, files]) => ({ key: `${level}/${kind}/${name}`, level, kind, name, files }));
};

const isMemoryOf = (place: string, { steps }: Inside): boolean =>
  place !== "claude" || (steps.length > 2 && steps[1] === MEMORY_FOLDER);

const textsOf = (seen: Seen): readonly Offered[] => {
  const { place, at, level, kind } = seen.spot;
  const all = inside(seen);
  const programs = all.filter((one) => leafOf(one) === MANIFEST && one.steps.length > 1).map(({ steps }) => `${folderOf(steps)}/`);
  const ending = place === "copilot" && at === "instructions" ? ".instructions.md" : ".md";
  return all
    .filter((one) => mayCome(kind, one) && leafOf(one).endsWith(ending))
    .filter((one) => kind !== "memory" || isMemoryOf(place, one))
    .filter((one) => !programs.some((folder) => `${folderOf(one.steps)}/`.startsWith(folder)))
    .map(({ file }) => ({
      key: `${level}/${kind}/${file}`,
      level,
      kind,
      name: file,
      files: [{ place, file, level, kind, name: file }],
    }));
};

const addressOf = ({ level, kind, name }: Pick<Row, "level" | "kind" | "name">): string =>
  `${levelOf(level)}/${kind}/${name}`.toLowerCase();

/** What could be brought: no document says it, and no file of it is one Tisty writes. */
export function offeredIn(
  seen: readonly Seen[],
  rows: readonly Row[],
  { files: kept }: Pick<Mirrored, "files">,
): readonly Offered[] {
  const held = new Set(rows.map(addressOf));
  const written = new Set(kept.map(({ place, file }) => `${place}/${file}`.toLowerCase()));
  const isNew = (one: ToBring) => !held.has(addressOf(one)) && !written.has(`${one.place}/${one.file}`.toLowerCase());
  let many = 0;
  return seen
    .flatMap((one) => (one.spot.kind === "skill" ? skillsOf(one) : textsOf(one)))
    .map((one) => ({ ...one, files: one.files.filter(isNew) }))
    .filter(({ files }) => {
      many += files.length;
      return files.length > 0 && many <= MOST_FILES;
    });
}

const LED = /^@(tisty-rules|tisty-memory|shared-[^/]+)\.md$/;
/** Whether all a file says is where to read the files Tisty writes, so that it holds no memory. */
export const onlyLeads = (text: string): boolean =>
  text
    .split(/\r?\n/)
    .map((one) => one.trim())
    .every((one) => one === "" || LED.test(one));

/** How many files of the assistants wait, but for what they remember. */
export const filesIn = (offered: readonly Offered[]): number =>
  offered.reduce((sum, { kind, files }) => sum + (kind === "memory" ? 0 : files.length), 0);

/** The folders of this computer for the assistants whose memory was not brought. */
export function memoryFolders(
  offered: readonly Offered[],
  folders: readonly FolderCard[],
  home: string | null,
): readonly string[] {
  const named = new Set(offered.filter(({ kind }) => kind === "memory").map(({ level }) => assistantNamed(level)));
  return home === null ? [] : folders.filter((one) => one.parent === home && named.has(one.name)).map(({ id }) => id);
}
