import type { AgentWhom, MirrorAsked, MirrorTo } from "tisty-api";
import { HERE } from "./founded.ts";
import type { Row } from "./held.ts";
import type { OwnFile } from "./mirrors.ts";

/** Those whose files come back to Tisty too, or only what Tisty writes. */
export type Ways = "both" | "out";

const to = (place: string, path: string, head?: string): MirrorTo => ({
  place,
  path,
  ...(head !== undefined && { head }),
  takes: "by-extension",
});

/**
 * What each mirror keeps, by what the `agent` field of a document says, and the files it goes to. Tisty knows a mirror by
 * its name and these very words: changed, the person is asked for it again.
 */
const LINKS: Readonly<Record<string, readonly [agent: string, to: readonly MirrorTo[]]>> = {
  "claude-main": ["claude/rule/CLAUDE.md", [to("claude", "CLAUDE.md")]],
  "claude-rules": ["claude/rule/rules/{name...}", [to("claude", "rules/{name...}")]],
  "claude-skills": ["claude/skill/{name...}", [to("claude", "skills/{name...}")]],
  "codex-main": ["codex/rule/AGENTS.md", [to("codex", "AGENTS.md")]],
  "codex-override": ["codex/rule/AGENTS.override.md", [to("codex", "AGENTS.override.md")]],
  "codex-skills": ["codex/skill/{name...}", [to("agents", "skills/{name...}")]],
  "dsh-skills": ["dsh/skill/{name...}", [to("agents", "skills/{name...}")]],
  "copilot-main": ["copilot/rule/copilot-instructions.md", [to("copilot", "copilot-instructions.md")]],
  "copilot-rules": ["copilot/rule/instructions/{name...}", [to("copilot", "instructions/{name...}")]],
  "copilot-skills": ["copilot/skill/{name...}", [to("copilot", "skills/{name...}")]],
  "gemini-main": ["gemini/rule/tisty-rules.md", [to("gemini", "tisty-rules.md")]],
  "gemini-memory": ["gemini/rule/tisty-memory.md", [to("gemini", "tisty-memory.md")]],
  "gemini-skills": ["gemini/skill/{name...}", [to("gemini", "skills/{name...}")]],
  "cursor-skills": ["cursor/skill/{name...}", [to("cursor", "skills/{name...}")]],
  "dsh-main": ["dsh/rule/AGENTS.md", [to("dsh", "AGENTS.md")]],
  "all-rules": [
    "global/rule/{name}.md",
    [
      to("claude", "rules/{name}.md"),
      to("copilot", "instructions/{name}.instructions.md", '---\napplyTo: "**"\n---\n'),
      to("gemini", "shared-{name}.md"),
      to("antigravity", "rules/{name}.md", "---\ntrigger: always_on\n---\n"),
    ],
  ],
  "all-skills": [
    "global/skill/{name...}",
    ["agents", "claude", "kiro", "cline", "antigravity-skills", "antigravity-own"].map((place) =>
      to(place, "skills/{name...}"),
    ),
  ],
};
/** A rule for every assistant waits for a yes on each computer before it goes out there. */
const ASKED_FIRST = "all-rules";

const linkOf = (mirror: string, way: Ways): MirrorAsked => {
  const [agent, files] = LINKS[mirror];
  return {
    mirror,
    from: {
      every: { computers: ["this", "everyone"], marked: { field: "agent", as: HERE }, fields: { agent } },
    },
    to: files,
    way,
    ...(way === "both" && { asks: { in: true, out: false } }),
    elsewhere: true,
    ...(mirror === ASKED_FIRST && { first: true }),
    born: { field: "agent", crlf: "crlf", asIs: "as-is", bom: "bom", openEnd: "open-end" },
  };
};

/** The mirrors that go to any of those places. */
export const linksFor = (places: ReadonlySet<string>, way: Ways): readonly MirrorAsked[] =>
  Object.entries(LINKS)
    .filter(([, [, files]]) => files.some(({ place }) => places.has(place)))
    .map(([mirror]) => linkOf(mirror, way));

const patterned = (agent: string): RegExp =>
  new RegExp(
    `^${agent
      .split(/(\{name(?:\.\.\.)?\})/)
      .map((one) => ({ "{name}": "[^/]+", "{name...}": ".+" })[one] ?? one.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("")}$`,
  );

/** The mirror that carries what has that address, or null when none does. */
export const mirrorOf = (address: string): string | null =>
  Object.keys(LINKS).find((mirror) => patterned(LINKS[mirror][0]).test(address)) ?? null;

/** The places that mirror goes to. */
export const placesOf = (mirror: string): readonly string[] => LINKS[mirror][1].map(({ place }) => place);

/** What goes at the top of a file of it in that place. */
export const topOf = (mirror: string, place: string): string =>
  LINKS[mirror]?.[1].find((one) => one.place === place)?.head ?? "";

const SKILLS_OF: Readonly<Record<AgentWhom, string>> = {
  global: "all-skills",
  claude: "claude-skills",
  shared: "codex-skills",
};

/** The places a skill goes to, by whom it is for. */
export const skillPlaces = (to: AgentWhom): readonly string[] => placesOf(SKILLS_OF[to]);

const LED: readonly string[] = ["tisty-rules.md", "tisty-memory.md"];
const RULE_FOR_ALL = /^[^/]+\.md$/;

/** The file of that document that Gemini reads only through a line of its own, or null when there is none. */
function ledFile({ kind, level, name }: Pick<Row, "kind" | "level" | "name">): string | null {
  if (kind !== "rule") return null;
  if (level === "gemini") return LED.includes(name) ? name : null;
  return level === "global" && RULE_FOR_ALL.test(name) ? `shared-${name}` : null;
}

export const leadsFor = (rows: readonly Row[]): readonly string[] => [
  ...new Set(rows.flatMap((one) => ledFile(one) ?? [])),
];

/** As the name of a mirror may be. */
export const inName = (file: string): string =>
  file.replace(/[^A-Za-z0-9.-]/g, (one) => `_${one.charCodeAt(0).toString(16)}`);

const LINE = "gemini-line-";

/** The file Gemini stopped reading, for the line of it is not there as Tisty put it, or null. */
export function unledIn(doc: Parameters<typeof ledFile>[0], own: ReadonlyMap<string, OwnFile>): string | null {
  const file = ledFile(doc);
  const state = file && own.get(LINE + inName(file))?.state;
  return state && ["missing", "changed-outside", "changed-both"].includes(state) ? file : null;
}

/** The line Gemini reads a file through, as the plugin keeps it for itself, and the mirror that puts it there. */
export function leadOf(file: string): { readonly own: readonly [key: string, line: string]; readonly mirror: MirrorAsked } {
  const line = `@${file}`;
  const key = LINE + inName(file);
  return {
    own: [key, line],
    mirror: {
      mirror: key,
      from: { things: [{ own: key }] },
      to: [{ place: "gemini", path: "GEMINI.md", part: { kind: "line", at: line } }],
      way: "out",
    },
  };
}
