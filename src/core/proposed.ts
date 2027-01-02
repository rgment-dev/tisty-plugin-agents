import type { FieldsRead, FolderCard, ReviewCard } from "tisty-api";
import { HERE } from "./founded.ts";

/** What a header says, or null when it could not be told. */
type Fields = FieldsRead | null | undefined;

const KINDS = ["rule", "skill", "hook", "memory"] as const;
export type Made = (typeof KINDS)[number];

const TRIGGER = ["hook-event", "hook-tools", "hook-timeout", "hook-agents"] as const;
const ON = "on-";

const listed = (fields: Fields, name: string): readonly string[] => {
  const said = fields?.[name];
  if (said === undefined) return [];
  return Array.isArray(said) ? said.map(String) : [String(said)];
};

const addressIn = (fields: Fields): readonly string[] => listed(fields, "agent");

/** Whether a yes would also take the document back to another file or another computer. */
export function isRetargeted({ fields }: ReviewCard, now: Fields): boolean {
  const is = addressIn(now);
  return fields !== null && is.length > 0 && [...is].sort().join() !== [...addressIn(fields)].sort().join();
}

/** When a hook would run, beside when it does now, or null while that stays. */
export function retimedBy({ fields }: ReviewCard, now: Fields): { readonly was: string; readonly now: string } | null {
  if (!fields || !now) return null;
  const said = (one: Fields) =>
    TRIGGER.flatMap((name) => {
      const all = listed(one, name);
      return all.length > 0 ? [`${name}: ${all.join(", ")}`] : [];
    }).join("\n");
  const [was, would] = [said(now), said(fields)];
  return was === would ? null : { was, now: would };
}

/** What an assistant asks to make, as far as its header tells. */
export function madeBy({ title, fields }: ReviewCard): { readonly kind: Made | null; readonly name: string } {
  const [, kind, name = "", ...inside] = (addressIn(fields)[0] ?? "").split("/");
  const rest = kind === "skill" ? name : [name, ...inside].join("/");
  return { kind: KINDS.find((one) => one === kind) ?? null, name: title ?? rest };
}

/** Whether it is of the assistants, as far as its header tells. */
export const isOfAssistants = ({ fields }: ReviewCard): boolean => fields === null || addressIn(fields).length > 0;

/** The folder that says whose computer is what is in that one, or null when none does. */
export function whoseIn(folder: string | null, folders: readonly FolderCard[]): FolderCard | null {
  const all = new Map(folders.map((one) => [one.id, one]));
  const seen = new Set<string>();
  for (let at = folder; at !== null && !seen.has(at); at = all.get(at)?.parent ?? null) {
    seen.add(at);
    const one = all.get(at);
    if (one?.computer) return one;
  }
  return null;
}

/** What its `agent` field says when it is for the computer its folder is of, or null when that is not for this one to say. */
export function byFolder(
  fields: Fields,
  folder: string | null,
  folders: readonly FolderCard[],
): readonly string[] | null {
  const said = addressIn(fields).filter((one) => !one.startsWith(ON));
  if (said.length === 0) return null;
  const whose = whoseIn(folder, folders)?.computer;
  if (!whose || whose === "other") return null;
  return [...said, ...(whose === "this" ? [HERE] : [])];
}
