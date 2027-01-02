import type { AgentRow, AgentWhom, Answer, FieldsRead } from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";
import type { NewHook, NewSkill } from "../core/folder.ts";
import {
  type CopyInto,
  copiedTo,
  copyOf,
  newHookText,
  newRuleText,
  newSkillText,
  NotCopied,
  skillsMoved,
  Taken,
} from "../core/founded.ts";
import { ended } from "../core/settling.ts";
import type { SkillHeader } from "../core/skill-head.ts";
import type { Trigger } from "../core/trigger.ts";
import { agentRows } from "./agents.ts";
import { docsIn, foldersHeld, wordsIn } from "./docs.ts";
import { keep, keptUnder } from "./store.ts";

export interface Founded {
  readonly answer: Answer;
  readonly id?: string | null;
}

async function create(text: string): Promise<Founded> {
  const { answer, id } = await call("docs.create", { text });
  return { answer: ended(answer), id: id || null };
}

/** Makes it though a file says something else already, which stays as it is. */
export async function createBeside(text: string): Promise<Founded> {
  const { answer, id } = await call("docs.create", { text, leaveTaken: true });
  return { answer: ended(answer), id: id || null };
}

const isUnfit = (why: unknown): boolean => why instanceof Refused && why.why === "unfit";

/** The rules, skills and hooks that reach this computer: the ones for all and its own. */
export async function rowsHere(): Promise<readonly AgentRow[]> {
  const [rows, folders] = await Promise.all([agentRows(), foldersHeld()]);
  const mine = folders.filter((one) => one.computer === "this").map((one) => one.id);
  const tops = mine.filter((id) => !mine.includes(folders.find((one) => one.id === id)?.parent ?? ""));
  const own = new Set((await Promise.all(tops.map(docsIn))).flat().map((one) => one.id));
  return rows.filter((one) => one.everyone || own.has(one.id));
}

/** Only a command makes one, and Tisty takes its questions for as long as it runs. */
export async function createRule(to: string): Promise<Founded> {
  const text = newRuleText(to, await agentRows());
  if (text === null) throw new Taken("rule", to);
  // A file that assistant has already stays as it is, and waits for them to choose.
  return createBeside(text);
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

const intoOf = async (body: string, to: string, rows: readonly AgentRow[]) => {
  const doc = copiedTo(to, rows);
  return copyOf(body, to, rows, doc === null ? null : { doc, body: (await wordsIn(doc)).body });
};

/** Where each copy of a rule would go, or why it would not be made. One that could not be read is left out. */
export async function copiesInto(
  body: string,
  to: readonly string[],
  rows: readonly AgentRow[],
): Promise<ReadonlyMap<string, CopyInto | NotCopied>> {
  const all = await Promise.all(
    to.map(async (one) => [one, await intoOf(body, one, rows).catch(() => null)] as const),
  );
  return new Map(all.flatMap(([one, into]) => (into ? [[one, into] as const] : [])));
}

/** What keeps it from being made is that file when its words alone could be made a document. */
const isOutside = (text: string): Promise<boolean> =>
  call("docs.create", { text, try: true }).then(
    () => true,
    () => false,
  );

async function copyIn(text: string, to: string): Promise<Founded> {
  try {
    return await create(text);
  } catch (why) {
    throw isUnfit(why) && (await isOutside(text)) ? new NotCopied("outside", to) : why;
  }
}

/** What was read before the click goes in `known`, since Tisty takes what asks the person only within a second of it. */
export async function copyRule(id: string, to: string, known?: CopyInto | NotCopied): Promise<Founded> {
  const into = known ?? (await intoOf((await wordsIn(id)).body, to, await rowsHere()));
  if (!into) throw new Error("that assistant has no room for it");
  if (into instanceof NotCopied) throw into;
  if (into.doc === null) return copyIn(into.text, to);
  const { answer } = await call("docs.append", { id: into.doc, text: into.text });
  return { answer: ended(answer) };
}

export async function moveSkills(
  ids: readonly string[],
  to: AgentWhom,
  known?: readonly AgentRow[],
): Promise<Founded> {
  const rows = known ?? (await rowsHere());
  if (!rows.some((one) => ids.includes(one.id))) throw new Error("none of those skills is there");
  const moved = skillsMoved(ids, to, rows);
  if (moved.length === 0) return { answer: "done" };
  const { answer } = await call("docs.setFields", {
    items: moved.map(({ id, address }) => ({ id, fields: { agent: address } })),
  });
  return { answer: ended(answer) };
}

const LEFT_SHORT = "left-short";

/** The skills the person left as they are, though some assistant does not get them. */
export const leftShort = async (has: (permission: string) => boolean): Promise<ReadonlySet<string>> =>
  new Set(has("store.own") ? (await keptUnder(LEFT_SHORT).catch(() => new Map<string, unknown>())).keys() : []);

export async function leaveShort(ids: readonly string[]): Promise<Founded> {
  for (const id of ids) await keep(LEFT_SHORT, id, true);
  return { answer: "done" };
}

const headed = async (
  id: string,
  print: string | null,
  fields: FieldsRead,
  header?: "words",
): Promise<Founded> => {
  const { answer } = await call("docs.setFields", { items: [{ id, ...(print !== null && { print }), fields, ...(header && { header }) }] });
  return { answer: ended(answer) };
};

/** Has it say it is for the computer its folder is of. */
export const goByFolder = (id: string, print: string | null, agent: readonly string[]) => headed(id, print, { agent });

/** A field is on one line, so what is written on several is joined. */
export const setHeader = (id: string, print: string | null, { name, description }: SkillHeader) =>
  headed(id, print, { name, description: description.trim().split(/\s+/).join(" ") }, "words");

export const setTrigger = (id: string, print: string | null, { event, tools, timeoutSeconds, agents }: Trigger) =>
  headed(id, print, {
    "hook-event": event,
    "hook-tools": tools,
    "hook-timeout": timeoutSeconds,
    "hook-agents": agents,
  });
