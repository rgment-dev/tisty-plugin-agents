import type { Answer, Thing, VersionCard } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import type { CardFile } from "../core/card-files.ts";
import type { FileCopies } from "../core/copies.ts";
import { pages } from "./docs.ts";

const versionsOf = async (of: Thing): Promise<readonly VersionCard[]> =>
  (await pages((after) => call("history.list", { of, ...after }))).flatMap(({ items }) => items);

/** The copies of each of those files, by its path. Without the permission none can be read. */
export async function copiesOf(files: readonly CardFile[], isAllowed: boolean): Promise<FileCopies> {
  const all = files.map(
    async ({ path, place, file }) =>
      [path, isAllowed ? await versionsOf({ place, file }).catch(() => null) : null] as const,
  );
  return new Map(await Promise.all(all));
}

export const copyText = async (of: Thing): Promise<string> =>
  (await pages((after) => call("history.get", { of, ...after }))).map(({ text }) => text).join("");

export async function goBackTo(of: Thing): Promise<{ readonly answer: Answer }> {
  const { answer } = await call("history.restore", { of });
  return { answer: answer === "done" ? "done" : "declined" };
}
