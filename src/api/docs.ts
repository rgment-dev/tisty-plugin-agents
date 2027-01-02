import type { DocListed, DocRead, FolderCard, MadeBy } from "tisty-api";
import { call } from "../../sdk/bridge.ts";
import { type Held, heldIn, homesIn } from "../core/held.ts";

const PAGES_AT_MOST = 20;

export async function pages<P extends { readonly next: string | null }>(
  read: (after: { after?: string }) => Promise<P>,
): Promise<P[]> {
  const all: P[] = [];
  let after: string | null = null;
  do {
    const page: P = await read(after ? { after } : {});
    all.push(page);
    after = page.next;
  } while (after && all.length < PAGES_AT_MOST);
  return all;
}

export const foldersHeld = async (): Promise<readonly FolderCard[]> =>
  (await call("docs.listFolders", {})).items;

const docsIn = async (folder: string): Promise<DocListed[]> =>
  (await pages((after) => call("docs.list", { folder, fields: true, ...after }))).flatMap((one) => one.items);

/** What is in AGENTS now. */
export async function agentsHeld(): Promise<Held> {
  const folders = await foldersHeld();
  const { folder } = homesIn(folders);
  return heldIn(folders, folder ? await docsIn(folder) : []);
}

/** What Tisty is to tell of it too. */
type Told = DocRead & { readonly by?: MadeBy | null };
type Worded = Pick<DocRead, "changedAt" | "fields" | "folder" | "print" | "title" | "wordsFields"> & {
  readonly body: string;
  /** Whose words they are, or null when Tisty does not tell. */
  readonly by: MadeBy | null;
};

/** All a document says, with its headers told apart and where it is. */
export async function wordsIn(id: string): Promise<Worded> {
  const all = await pages((after): Promise<Told> => call("docs.get", { id, ...after }));
  const [{ by = null, changedAt, fields, folder, print, title, wordsFields }] = all;
  return { by, changedAt, fields, folder, print, title, wordsFields, body: all.map((one) => one.body.text).join("") };
}

/** Opens the page of the folder, at one of the names in `opens` of the manifest. */
export const openPage = (at: string) => call("ui.open", { kind: "page", id: at });
export const openHistory = (id: string) => call("ui.open", { kind: "history", id });
/** Where the person says which assistants may read the skills of all. */
export const openAgentsSettings = () => call("ui.open", { kind: "settings", section: "agents" });
export const openDoc = (id: string) => call("ui.open", { kind: "doc", id });
