import type { Answer, FileCard, FileRead, PlaceCard } from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";
import { broughtText, NotBrought } from "../core/brought.ts";
import type { Row } from "../core/held.ts";
import type { Mirrored } from "../core/mirrors.ts";
import type { ScriptFile } from "../core/hook-found.ts";
import { type Offered, offeredIn, onlyLeads, type Spot, spotsIn, type ToBring } from "../core/spots.ts";
import { createBeside } from "./founding.ts";

type Has = (permission: string) => boolean;
type Kinds = Parameters<typeof spotsIn>[1];

interface Around {
  readonly places: readonly PlaceCard[];
  readonly rows: readonly Row[];
  readonly kept: Mirrored;
}

/** The files of the assistants that are no document yet. */
export interface Files {
  offered(around: Around, has: Has, kinds?: Kinds): Promise<readonly Offered[]>;
  /** Has them looked for anew. */
  forget(): void;
}

// What is drawn is read at each change of a document, and a folder may hold thousands of files.
const KNOWN_FOR_MS = 60_000;

type Under = Pick<Parameters<typeof call<"files.list">>[1], "of" | "endings" | "deep">;

/** All there is there: a page of it may come with none and still not be the last. */
export async function filesUnder(where: Under): Promise<readonly FileCard[]> {
  const found: FileCard[] = [];
  let after: string | null = null;
  do {
    const read: Awaited<ReturnType<typeof call<"files.list">>> = await call("files.list", {
      ...where,
      ...(after !== null && { after }),
    });
    found.push(...read.items);
    after = read.next;
  } while (after !== null);
  return found;
}

const holdsNothing = ({ place, at }: Spot): Promise<boolean> =>
  call("files.read", { of: { place, file: at }, form: "text" }).then(
    ({ content, next }) => next === null && content.form === "text" && onlyLeads(content.text),
    () => false,
  );

const filesAt = async (spot: Spot): Promise<readonly FileCard[]> => {
  try {
    const { place, at, endings } = spot;
    const files = await filesUnder({ of: { place, file: at }, ...(endings && { endings }) });
    return spot.led && files.length > 0 && (await holdsNothing(spot)) ? [] : files;
  } catch (why) {
    if (why instanceof Refused && why.why === "missing") return [];
    throw why;
  }
};

export function filesOfAssistants(): Files {
  const known = new Map<string, { readonly since: number; readonly files: Promise<readonly FileCard[]> }>();
  const filesOf = (spot: Spot) => {
    const key = `${spot.place}/${spot.at}`;
    const last = known.get(key);
    if (last && performance.now() - last.since < KNOWN_FOR_MS) return last.files;
    const files = filesAt(spot);
    known.set(key, { since: performance.now(), files });
    files.catch(() => known.delete(key));
    return files;
  };
  return {
    forget: () => known.clear(),
    async offered({ places, rows, kept }, has, kinds) {
      if (!has("files.read")) return [];
      const seen = spotsIn(places, kinds).map(async (spot) => ({ spot, files: await filesOf(spot) }));
      const all = await Promise.allSettled(seen);
      const read = all.flatMap((one) => (one.status === "fulfilled" ? [one.value] : []));
      const [failed] = all.flatMap((one) => (one.status === "rejected" ? [one.reason] : []));
      if (read.length === 0 && failed) throw failed;
      return offeredIn(read, rows, kept);
    },
  };
}

const bytesOf = (coded: string): Uint8Array => Uint8Array.from(atob(coded), (one) => one.charCodeAt(0));

/** All the bytes of a file, unless Tisty covers something of it. */
export async function readWhole({ place, file }: ScriptFile): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let after: string | null = null;
  do {
    const read: FileRead = await call("files.read", {
      of: { place, ...(file !== undefined && { file }) },
      form: "bytes",
      ...(after !== null && { after }),
    });
    if (read.veiled > 0) throw new NotBrought("secret");
    if (read.content.form === "bytes") parts.push(bytesOf(read.content.bytes));
    after = read.next;
  } while (after !== null);
  return new Uint8Array(await new Blob(parts as BlobPart[]).arrayBuffer());
}

/** A file that did not come in, and why. */
export interface LeftOut {
  readonly name: string;
  readonly why: unknown;
}

export interface Brought {
  readonly answer: Answer;
  readonly left: readonly LeftOut[];
}

export const holdsSecret = (why: unknown): boolean =>
  why instanceof Refused && why.data !== undefined && "cause" in why.data && why.data.cause === "secret";

const isHead = ({ kind, name }: ToBring): boolean => kind === "skill" && /\/SKILL\.md$/i.test(name);

/** Makes each file a document, with a question for each. It ends at the first no, and without the file that heads it a skill stays out whole. */
export async function bring(all: readonly Offered[]): Promise<Brought> {
  const left: LeftOut[] = [];
  for (const { files } of all)
    for (const one of files)
      try {
        const { answer } = await createBeside(broughtText(one, await readWhole(one)));
        if (answer !== "done") return { answer, left };
      } catch (why) {
        left.push({ name: one.name, why: holdsSecret(why) ? new NotBrought("secret") : why });
        if (one === files[0] && isHead(one)) break;
      }
  return { answer: "done", left };
}
