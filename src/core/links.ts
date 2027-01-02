import type { AgentRow, AgentWhom, MirrorAsked, MirrorTo } from "tisty-api";
import { HERE } from "./founded.ts";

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

const SKILLS_OF: Readonly<Record<AgentWhom, string>> = {
  global: "all-skills",
  claude: "claude-skills",
  shared: "codex-skills",
};

/** The places a skill goes to, by whom it is for. */
export const skillPlaces = (to: AgentWhom): readonly string[] => LINKS[SKILLS_OF[to]][1].map(({ place }) => place);

const LED = ["tisty-rules.md", "tisty-memory.md"];

/** The files of those documents that Gemini reads only through a line of its own. */
export const leadsFor = (rows: readonly AgentRow[]): readonly string[] =>
  LED.filter((file) => rows.some(({ level, name }) => level === "gemini" && name === file));

const inName = (file: string): string =>
  file.replace(/[^A-Za-z0-9.-]/g, (one) => `_${one.charCodeAt(0).toString(16)}`);

/** The line Gemini reads a file through, as the plugin keeps it for itself, and the mirror that puts it there. */
export function leadOf(file: string): { readonly own: readonly [key: string, line: string]; readonly mirror: MirrorAsked } {
  const line = `@${file}`;
  const key = `gemini-line-${inName(file)}`;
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
