import type { Thing } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import { pages } from "./docs.ts";

const thingOf = (doc: string): Thing => ({ doc });

/** What the plugin keeps on this computer of a document, under that name. */
export const keptOf = async (key: string, doc: string): Promise<unknown> =>
  (await call("store.get", { key, of: thingOf(doc) })).value;

/** The same of every document that has one. */
export async function keptUnder(key: string): Promise<ReadonlyMap<string, unknown>> {
  const all = await pages((after) => call("store.getAll", { key, ...after }));
  return new Map(
    all.flatMap(({ items }) => items).flatMap(({ of, value }) => (of && "doc" in of && of.doc ? [[of.doc, value]] : [])),
  );
}

/** Keeps it for the plugin alone, of no document. */
export const keepOwn = (key: string, value: unknown) => call("store.set", { key, value });

export const keep = (key: string, doc: string, value: unknown) =>
  call("store.set", { key, of: thingOf(doc), value });
