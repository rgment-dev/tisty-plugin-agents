import type { DocListed } from "tisty-api";
import type { Row } from "../src/core/held.ts";
import { docCard } from "./samples.ts";

/** What the headers of a document say, and its title, for it to be that row. */
export const headOf = ({ kind, level, name, label }: Row): Pick<DocListed, "title" | "fields" | "wordsFields"> => ({
  title: label,
  fields: { agent: `${level === "shared" ? "codex" : level}/${kind}/${name}` },
  wordsFields: kind === "skill" && name.endsWith("/SKILL.md") ? { name: label } : null,
});

/** The documents of those rows, in the folder of all or in the one of this computer. */
export const docsOf = (rows: readonly Row[], home = "home"): readonly DocListed[] =>
  rows.map((one) => docCard(one.id, one.everyone ? "root" : home, { changedAt: null, ...headOf(one) }));

/** What is listed of AGENTS when it holds those rows. */
export const listed = (...rows: readonly Row[]) => ({ items: docsOf(rows), apart: [], next: null });
