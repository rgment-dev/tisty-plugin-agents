import type { Outcome, PlaceCard } from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";
import { agentOf } from "../core/assistants.ts";
import { broughtHook, NotBrought, textOf } from "../core/brought.ts";
import {
  type FoundHook,
  foundIn,
  hookFolders,
  type Looked,
  nameIn,
  OtherScript,
  scriptIn,
  type ScriptFile,
  unseenIn,
  withScript,
} from "../core/hook-found.ts";
import { HOOK_FILES, suggestedTo } from "../core/hook-links.ts";
import { type HookRun, runsIn } from "../core/hook-runs.ts";
import { agentsHeld } from "./docs.ts";
import { filesUnder, holdsSecret, readWhole } from "./files.ts";
import { create, type Founded } from "./founding.ts";
import { onWindows } from "./hooks.ts";
import { placesGiven } from "./places.ts";

const LARGEST_BYTES = 1024 * 1024;

/** A file that is not there or cannot be read has no hook to show; only a no to the plugin is told. */
const orNone = <T>(why: unknown, none: T): T => {
  if (why instanceof Refused && why.why !== "denied") return none;
  throw why;
};

const copilotFiles = async (place: string): Promise<readonly string[]> => {
  const items = await filesUnder({ of: { place, file: "hooks" }, endings: ["json"], deep: false });
  return items.flatMap(({ of }) => of.file ?? []).sort();
};

/** The files that assistant reads its hooks from in that folder, each with the person's own in it. */
export async function hookFilesIn(agent: string, place: string): Promise<readonly { readonly file: string; readonly runs: readonly HookRun[] }[]> {
  const files = agentOf(agent) === "copilot" ? await copilotFiles(place).catch((why) => orNone(why, [])) : [HOOK_FILES[agent]];
  return Promise.all(
    files.map((file) =>
      call("files.read", { of: { place, file }, form: "data" }).then(
        ({ content }) => ({ file, runs: content.form === "data" ? runsIn(agent, content.value) : [] }),
        (why: unknown) => orNone(why, { file, runs: [] }),
      ),
    ),
  );
}

const isThere = (place: string, file: string): Promise<boolean> =>
  call("files.list", { of: { place, file }, deep: false }).then(
    () => true,
    () => false,
  );

/** Whether it came in a repository, as far as the folder given tells. */
async function isCloned({ place, file }: Required<ScriptFile>): Promise<boolean> {
  const steps = file.split("/").slice(0, -1);
  const above = steps.map((_, at) => `${steps.slice(0, at + 1).join("/")}/.git`);
  return (await Promise.all([".git", ...above].map((one) => isThere(place, one)))).includes(true);
}

/** Reads a script whole, or tells why it cannot be a hook. */
export async function lookAt({ place, file }: ScriptFile): Promise<Looked> {
  try {
    const [card] = await filesUnder({ of: { place, ...(file !== undefined && { file }) } });
    if (!card) return "missing";
    if (card.bytes > LARGEST_BYTES) return "too-big";
    const text = textOf(await readWhole(card.of.file === undefined ? { place } : { place, file: card.of.file }));
    return { text, isCloned: file !== undefined && (await isCloned({ place, file })) };
  } catch (why) {
    if (why instanceof NotBrought) return why.why === "secret" ? "secret" : "not-text";
    if (holdsSecret(why)) return "secret";
    return orNone(why, "missing");
  }
}

/** The hooks of the person's own in the folders they let be read, each with its script when it is in one of them. */
export async function hooksFound(): Promise<readonly FoundHook[]> {
  const [places, { rows }] = await Promise.all([placesGiven(), agentsHeld()]);
  const files = await Promise.all(hookFolders(places).map(({ agent, place }) => hookFilesIn(agent, place)));
  const runs = files.flat().flatMap((one) => one.runs);
  return Promise.all(
    foundIn(runs, onWindows()).map(async (one) => {
      const at = one.runs && scriptIn(one.runs.script, places, onWindows());
      return at ? withScript(one, await lookAt(at), rows) : one;
    }),
  );
}

/** Has the person let the folders with hooks that are not seen be read. */
export const letHooksBeRead = (places: readonly PlaceCard[]) =>
  call("places.ask", { kind: "folder", uses: ["read"], suggest: suggestedTo(unseenIn(places), onWindows()) });

/** Has the person say where its script is, when it is in none of the folders they gave. */
export async function chooseScript(one: FoundHook): Promise<{ readonly answer: Outcome; readonly hook: FoundHook }> {
  if (!one.runs) return { answer: "done", hook: one };
  const name = nameIn(one.runs.script);
  const { answer, items } = await call("places.ask", {
    ...{ kind: "files", uses: ["read"], once: true },
    endings: [name.slice(name.lastIndexOf(".") + 1)],
  });
  const [chosen] = items;
  if (answer !== "done" || !chosen) return { answer, hook: one };
  if (chosen.title.toLowerCase() !== name) throw new OtherScript(name);
  const { rows } = await agentsHeld();
  return { answer, hook: withScript(one, await lookAt({ place: chosen.place }), rows) };
}

/** Makes it a document of this computer, as its script was read. */
export async function bringHook({ runs, text, agents, timeoutSeconds }: FoundHook): Promise<Founded> {
  if (!runs || text === null) throw new NotBrought("not-text");
  const name = nameIn(runs.script);
  return create(broughtHook(name, text, { event: runs.event, tools: runs.tools, timeoutSeconds, agents }));
}
