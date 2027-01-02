import type { PlaceCard } from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";
import { cameFrom } from "../core/came.ts";
import { type CardRead, isProposable } from "../core/card.ts";
import { filesIn } from "../core/card-files.ts";
import { type Carried, carriedIn } from "../core/carried.ts";
import { type Here, hereOf, isAllOff, type Rival, whoseOf } from "../core/here.ts";
import type { Period } from "../core/hook-figures.ts";
import { hookIn } from "../core/hook-links.ts";
import { seatsOf } from "../core/hook-seats.ts";
import { unledIn } from "../core/links.ts";
import { type FileAt, type Mirrored, NOT_KEPT, rivalsOf, unagreedIn } from "../core/mirrors.ts";
import { byFolder, whoseIn } from "../core/proposed.ts";
import { type Reach, reachIn } from "../core/reach.ts";
import { skillUseOf } from "../core/skill-use.ts";
import { activitiesOf, figuresOf, type Has } from "./activity.ts";
import { copiesOf } from "./copies.ts";
import { foldersHeld, wordsIn } from "./docs.ts";
import { copiesInto, rowsHere } from "./founding.ts";
import { entriesOf } from "./hook-entries.ts";
import { hooksKnown, lacksProgram } from "./hooks.ts";
import { keptByMirrors } from "./mirrors.ts";
import { placesGiven } from "./places.ts";
import { differenceOf, proposedTo } from "./reviews.ts";

export const setEditing = (on: boolean) => call("card.setEditing", { on });
export const resize = (height: number) => call("card.resize", { height });
export const copyText = (text: string) => call("ui.copy", { text });
export const copyLink = (id: string) => call("ui.copy", { doc: id });
export const copyPath = ({ place, file }: FileAt) => call("card.copyPath", { kind: "place", place, path: file });
export const openMenu = ({ place, file }: FileAt, x: number, y: number) =>
  call("card.openMenu", { kind: "place", place, path: file, x, y });

/** What was read of the document and of this computer. */
interface Told {
  readonly doc: Carried;
  readonly said: Awaited<ReturnType<typeof wordsIn>>;
  /** Null when Tisty could not tell. */
  readonly kept: Mirrored | null;
  readonly places: readonly PlaceCard[];
}

/** The figures, or only whether the person has to allow them: the rest of the card stands without. */
const counted = async <T>(
  has: Has,
  figures: () => Promise<T>,
): Promise<T | Pick<CardRead, "figuresDenied">> =>
  has("activity.read")
    ? figures().catch((why: unknown) => ({
        figuresDenied: why instanceof Refused && why.why === "denied",
      }))
    : { figuresDenied: true };

const useOf = async (id: string): Promise<Pick<CardRead, "use">> => {
  const activity = (await activitiesOf([id])).get(id);
  return { use: activity && (skillUseOf(activity) ?? undefined) };
};

const hookedOf = async (
  { doc, said, kept, places }: Told,
  id: string,
  period: Period,
  has: Has,
): Promise<Pick<CardRead, "hook" | "figuresDenied">> => {
  const hook = hookIn(id, doc, said);
  const known = await hooksKnown(has, kept, places);
  const seats = seatsOf(hook, known, said.changedAt);
  const [entries, lacks, ran] = await Promise.all([
    entriesOf(hook, seats[0], known, has).catch(() => []),
    lacksProgram(hook.name, has).catch(() => false),
    counted(has, async () => ({ figures: await figuresOf(id, period, has) })),
  ]);
  const came = cameFrom(said.by, said.changedAt);
  const hooked = { hook, seats, known, entries, came, lacksProgram: lacks };
  if (!("figures" in ran)) return { hook: { ...hooked, figures: null }, ...ran };
  return { hook: { ...hooked, ...ran } };
};

const moreOf = async (
  told: Told,
  id: string,
  here: Here,
  period: Period,
  has: Has,
): Promise<Partial<CardRead>> => {
  const { kind } = told.doc;
  if (kind === "skill") return counted(has, () => useOf(id));
  if (kind !== "hook" || here === "other-computer" || !has("processes.keep")) return {};
  return hookedOf(told, id, period, has).catch((why: unknown) => ({ hookFailed: why }));
};

type Waiting = Pick<
  CardRead,
  "proposed" | "proposedFailed" | "proposedWords" | "unagreed" | "unagreedWords" | "wordsFailed"
>;

const proposedOf = async (doc: Carried, id: string, has: Has): Promise<Waiting> => {
  if (!has("reviews.read") || !isProposable(doc)) return {};
  const proposed = await proposedTo(id).catch((why: unknown) => ({ proposedFailed: why }));
  if (!proposed || "proposedFailed" in proposed) return proposed ?? {};
  return differenceOf({ doc: id }, { review: proposed.review }).then(
    (proposedWords) => ({ proposed, proposedWords }),
    (why: unknown) => ({ proposed, wordsFailed: why }),
  );
};

const unagreedOf = async (id: string, { files }: Mirrored, has: Has): Promise<Waiting> => {
  const its = unagreedIn(id, files);
  if (!its) return {};
  const { place, file, waits: unagreed } = its;
  if (!has("mirror.in")) return { unagreed };
  return differenceOf({ place, file }, { doc: id }).then(
    (unagreedWords) => ({ unagreed, unagreedWords }),
    (why: unknown) => ({ unagreed, wordsFailed: why }),
  );
};

/** What its changes write in other documents, read before the click that asks for them. */
const reachingOf = async (
  { kind }: Carried,
  body: string,
  { copyTo }: Reach,
): Promise<Pick<CardRead, "rows" | "copiesInto">> => {
  if (kind !== "skill" && copyTo.length === 0) return {};
  const rows = await rowsHere().catch(() => undefined);
  if (!rows || kind === "skill") return { rows };
  return { rows, copiesInto: await copiesInto(body, copyTo, rows) };
};

const rivalIn = async (id: string, folders: Parameters<typeof whoseIn>[1]): Promise<readonly Rival[]> => {
  const said = await wordsIn(id);
  const carried = carriedIn(said);
  if (!carried) return [];
  return [{ title: said.title ?? carried.label, whose: whoseOf(whoseIn(said.folder, folders), carried) }];
};

/** All the card says of a document, or null for one that carries nothing of an assistant. */
export async function readCard(
  id: string,
  { has, period }: { readonly has: Has; readonly period: Period },
): Promise<CardRead | null> {
  const [said, told, places, folders] = await Promise.all([
    wordsIn(id),
    keptByMirrors(has).then(
      (kept) => ({ kept }),
      (why: unknown) => ({ kept: null, keptFailed: why }),
    ),
    placesGiven().catch(() => []),
    foldersHeld().catch(() => []),
  ]);
  const doc = carriedIn(said);
  if (!doc) return null;
  const { body, fields, folder, changedAt } = said;
  const kept = told.kept ?? NOT_KEPT;
  const files = filesIn(id, doc, body, kept, places);
  const whose = whoseOf(whoseIn(folder, folders), doc);
  const here = hereOf(id, doc, files, whose, kept);
  const reach = reachIn(doc, places);
  const [copies, rivals, ...parts] = await Promise.all([
    copiesOf(files, has("history.read")),
    Promise.all(rivalsOf(id, kept.files).map((one) => rivalIn(one, folders).catch(() => []))),
    moreOf({ doc, said, kept: told.kept, places }, id, here, period, has),
    proposedOf(doc, id, has),
    here === "not-agreed" ? unagreedOf(id, kept, has) : {},
    reachingOf(doc, body, reach),
  ]);
  return {
    ...{ doc, title: said.title ?? doc.label, body, fields, files, here, whose, reach, changedAt, copies },
    ...told,
    isOff: told.kept !== null && isAllOff(kept),
    unled: unledIn(doc, kept.own),
    rivals: rivals.flat(),
    ...(here === "apart" && { byFolder: byFolder(fields, folder, folders) }),
    ...Object.assign({}, ...parts),
  };
}
