import type { AgentDoc, Answer, Thing } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import type { FileCopies } from "../core/copies.ts";
import { fileAt, type Mirrored } from "../core/mirrors.ts";
import { pages } from "./docs.ts";

const versionsOf = async (of: Thing) =>
  (await pages((after) => call("history.list", { of, ...after }))).flatMap(({ items }) => items);

/** The copies of each file the mirrors keep of the document. Without what the mirrors keep, or the permission, none could be read. */
export async function copiesOf(
  id: string,
  { places }: AgentDoc,
  kept: Mirrored | null,
  isAllowed: boolean,
): Promise<FileCopies> {
  const all = await Promise.all(
    places.map(async (at) => {
      if (!kept) return [[at.path, null] as const];
      const file = fileAt(at, id, kept.files);
      if (!file) return [];
      return [[at.path, isAllowed ? await versionsOf(file).catch(() => null) : null] as const];
    }),
  );
  return new Map(all.flat());
}

export const copyText = async (of: Thing): Promise<string> =>
  (await pages((after) => call("history.get", { of, ...after }))).map(({ text }) => text).join("");

export async function goBackTo(of: Thing): Promise<{ readonly answer: Answer }> {
  const { answer } = await call("history.restore", { of });
  return { answer: answer === "done" ? "done" : "declined" };
}
