import type { AgentDoc, AgentRow, AgentWhom, Answer, PlaceCard } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import { besideNew } from "../core/folder.ts";
import { leadOf, leadsFor, linksFor } from "../core/links.ts";
import type { Mirrored } from "../core/mirrors.ts";
import { copiesOfSkill, type SkillCopy } from "../core/skill-copies.ts";
import { wholeSkill } from "../core/skill-folders.ts";
import { ended } from "../core/settling.ts";
import { unreadIn } from "../core/spots.ts";
import { SYNCED_PLACES } from "../core/suggested.ts";
import { agentRows, agentsState } from "./agents.ts";
import { applyHere, pauseMirrors, type Round, runMirrors, takeOutHere } from "./mirrors.ts";
import { docsIn, foldersHeld } from "./docs.ts";
import { keepOwn } from "./store.ts";

type Has = (permission: string) => boolean;

/** The folders the person gave the plugin. */
export const placesGiven = async (): Promise<readonly PlaceCard[]> =>
  (await call("places.list", {})).items;

/** Has the person let the folders they gave be read, or the ones of any assistant when they gave none. */
export const letRead = (places: readonly PlaceCard[]) =>
  call("places.ask", { kind: "folder", uses: ["read"], suggest: unreadIn(places) });

/** What would change in each folder if a skill were for someone else, or were made for them. */
export const skillCopies = async (name: string, to: AgentWhom, from?: AgentWhom): Promise<readonly SkillCopy[]> =>
  copiesOfSkill(await placesGiven(), name, to, from);

const ledHere = async (): Promise<readonly string[]> => {
  const [state, rows, folders] = await Promise.all([agentsState(), agentRows(), foldersHeld()]);
  const docs = state.folder ? await docsIn(state.folder) : [];
  const read = { state, rows, folders, docs };
  return leadsFor([...besideNew(read, true), ...besideNew(read, false)]);
};

// Tisty takes what asks the person only within a second of their click, and their yes counts as one.
/** Has the person tick the folders of the assistants they use, and then say yes to what Tisty keeps in them. */
export async function keepInStep(has: Has): Promise<{ readonly answer: Answer }> {
  const led = ledHere().catch((): readonly string[] => []);
  const { answer, items } = await call("places.ask", {
    kind: "folder",
    uses: [
      "out",
      "obeyed",
      ...(has("mirror.in") ? (["in"] as const) : []),
      ...(has("files.read") ? (["read"] as const) : []),
    ],
    suggest: SYNCED_PLACES,
  });
  const given = new Set(items.flatMap(({ place, state }) => (state === "ready" ? [place] : [])));
  const links = linksFor(given, has("mirror.in") ? "both" : "out");
  if (answer !== "done" || links.length === 0) return { answer: "declined" };
  const files = given.has("gemini") && has("store.own") ? await led : [];
  for (const file of files) await keepOwn(...leadOf(file).own);
  const kept = await call("mirror.set", { mirrors: [...links, ...files.map((file) => leadOf(file).mirror)] });
  return { answer: ended(kept.answer) };
}

/** Looks at the files again and writes what is missing. Until the person gives a folder there is none to look at. */
export const runSync = (has: Has, { isKept }: Mirrored): Promise<Round> => (isKept ? runMirrors() : keepInStep(has));

/** Pauses what goes to an assistant, or to all, or lets it go on. */
export const setSync = (has: Has, on: boolean, { isKept }: Mirrored, agent?: string) =>
  on && !isKept ? keepInStep(has) : pauseMirrors(on, agent);

/** Has a document apply on this computer, or not. What no mirror keeps yet lacks the folder it goes to. */
export function setHere(
  has: Has,
  here: boolean,
  { id, doc, rows }: { readonly id: string; readonly doc: AgentDoc | null; readonly rows: readonly AgentRow[] },
  kept: Mirrored,
): Promise<{ readonly answer: Answer }> {
  const skill = doc?.kind === "skill" ? wholeSkill(id, rows) : null;
  const isHeld = (one: { readonly doc: string | null }) => one.doc !== null && (skill ?? [id]).includes(one.doc);
  const lacksFolder = doc?.kind !== "hook" && ![...kept.files, ...(kept.pauses ?? [])].some(isHeld);
  if (here && lacksFolder) return keepInStep(has);
  return (here ? applyHere : takeOutHere)(id, skill, kept);
}

/** Puts back the line Gemini reads that file through. */
export async function leadTo(file: string): Promise<{ readonly answer: Answer }> {
  const { own, mirror } = leadOf(file);
  await keepOwn(...own);
  const { answer } = await call("mirror.set", { mirrors: [mirror] });
  return { answer: ended(answer) };
}
