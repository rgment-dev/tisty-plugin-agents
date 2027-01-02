import type { AgentRow, AgentWhom, Answer, Outcome } from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";
import type { NewHook, NewSkill } from "../core/folder.ts";
import {
  type CopyInto,
  copiedTo,
  copyOf,
  newHookText,
  newRuleText,
  newSkillText,
  skillsMoved,
  Taken,
} from "../core/founded.ts";
import type { HeadTrouble, SkillHeader } from "../core/skill-head.ts";
import * as agents from "./agents.ts";
import { wordsIn } from "./docs.ts";

type Has = (permission: string) => boolean;

/** What the page read before the click: Tisty takes what asks the person only within a second of it. */
export interface Known {
  readonly has: Has;
  readonly rows?: readonly AgentRow[];
}

export interface Founded {
  readonly answer: Answer;
  readonly id?: string | null;
}

const ended = (answer: Outcome): Answer => (answer === "done" ? "done" : "declined");

async function create(text: string): Promise<Founded> {
  const { answer, id } = await call("docs.create", { text });
  return { answer: ended(answer), id: id || null };
}

/** The call of before makes some that this one cannot, and says why when it makes none either. */
const createOr = (text: string, before: () => Promise<Founded>): Promise<Founded> =>
  create(text).catch((why: unknown) => {
    if (why instanceof Refused && why.why === "unfit") return before();
    throw why;
  });

/** Only a command makes one, and Tisty takes its questions for as long as it runs. */
export async function createRule(to: string, has: Has): Promise<Founded> {
  const rows = has("docs.add") ? await agents.agentRows().catch(() => null) : null;
  const text = rows && newRuleText(to, rows);
  const before = () => agents.createRule(to);
  return text === null ? before() : createOr(text, before);
}

export async function makeSkill(
  asked: NewSkill,
  everyone: boolean,
  beside: readonly AgentRow[],
): Promise<Founded> {
  const text = newSkillText(asked, everyone, beside);
  if (text === null) throw new Taken("skill", asked.name);
  return create(text);
}

export async function makeHook(asked: NewHook, rows: readonly AgentRow[]): Promise<Founded> {
  const text = newHookText(asked, rows);
  if (text === null) throw new Taken("hook", asked.name);
  return create(text);
}

/** Where each copy of a rule would go. One that is not here is left to the call of before, which says why it cannot. */
export async function copiesInto(
  body: string,
  to: readonly string[],
  rows: readonly AgentRow[],
): Promise<ReadonlyMap<string, CopyInto>> {
  const read = async (one: string): Promise<readonly [string, CopyInto | null]> => {
    const doc = copiedTo(one, rows);
    if (doc === undefined) return [one, null];
    try {
      const into = doc === null ? null : { doc, body: (await wordsIn(doc)).body };
      return [one, copyOf(body, one, rows, into)];
    } catch {
      return [one, null];
    }
  };
  const all = await Promise.all(to.map(read));
  return new Map(all.flatMap(([one, into]) => (into ? [[one, into] as const] : [])));
}

export async function copyRule(id: string, to: string, into: CopyInto | undefined): Promise<Founded> {
  const before = () => agents.copyRule(id, to);
  if (!into) return before();
  if (into.doc === null) return createOr(into.text, before);
  const { answer } = await call("docs.append", { id: into.doc, text: into.text });
  return { answer: ended(answer) };
}

const readdressed = async (items: NonNullable<ReturnType<typeof skillsMoved>>): Promise<Founded> => {
  const { answer } = await call("docs.setFields", {
    items: items.map(({ id, address }) => ({ id, fields: { agent: address } })),
  });
  return { answer: ended(answer) };
};

const moving = (ids: readonly string[], to: AgentWhom, { has, rows }: Known) =>
  rows && has("docs.organize") ? skillsMoved(ids, to, rows) : null;

export function moveSkill(id: string, to: AgentWhom, known: Known): Promise<Founded> {
  const all = moving([id], to, known);
  return all ? readdressed(all) : agents.moveSkill(id, to);
}

export function giveShort(ids: readonly string[], known: Known): Promise<Founded> {
  const all = moving(ids, "global", known);
  return all ? readdressed(all) : agents.resolveShort(ids, "give");
}

/** Has it say it is for the computer its folder is of. */
export async function goByFolder(id: string, print: string, agent: readonly string[]): Promise<Founded> {
  const { answer } = await call("docs.setFields", { items: [{ id, print, fields: { agent } }] });
  return { answer: ended(answer) };
}

const LONGEST_FIELD = 1000;
const isLine = (said: string): boolean => [...said].length <= LONGEST_FIELD && !/\p{Cc}/u.test(said);

/** One that closes no header has nowhere to say it, and the call of before puts one above its words. It takes a longer one too. */
export async function setHeader(
  id: string,
  print: string,
  header: SkillHeader,
  trouble: HeadTrouble | null,
  has: Has,
): Promise<Founded> {
  const { name, description } = header;
  const isRead = trouble === null || trouble === "lacks";
  if (!isRead || !isLine(description) || !has("docs.organize")) return agents.setHeader(id, print, header);
  const { answer } = await call("docs.setFields", {
    items: [{ id, print, header: "words", fields: { name, description } }],
  });
  return { answer: ended(answer) };
}
