import type { AgentDoc, Answer, Thing } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import { type FileCopies, type FileCopy, fileAt, withCopies } from "../core/copies.ts";
import type { Mirrored } from "../core/mirrors.ts";
import { pages } from "./docs.ts";

const versionsOf = async (of: Thing) =>
  (await pages((after) => call("history.list", { of, ...after }))).flatMap(({ items }) => items);

/** The document with the copies of each file its mirrors keep. A file they tell nothing of stays as it was. */
export async function copiesOf(
  id: string,
  doc: AgentDoc,
  { files }: Mirrored,
): Promise<{ readonly doc: AgentDoc; readonly copies: FileCopies }> {
  const read = await Promise.all(
    doc.places.map(async (at) => {
      const file = fileAt(at, id, files);
      const told = file ? await versionsOf(file).catch(() => []) : [];
      return withCopies(at, told);
    }),
  );
  return {
    doc: { ...doc, places: read.map(({ at }) => at) },
    copies: new Map(read.map(({ at, copies }) => [at.path, copies])),
  };
}

export const copyText = async ({ of }: FileCopy): Promise<string> =>
  (await pages((after) => call("history.get", { of, ...after }))).map(({ text }) => text).join("");

export async function goBackTo({ of }: FileCopy): Promise<{ readonly answer: Answer }> {
  const { answer } = await call("history.restore", { of });
  return { answer: answer === "done" ? "done" : "declined" };
}
