import type { ActivityNote } from "tisty-api";
import { made, place, say } from "../../sdk/draw.ts";
import type { Hooked } from "../core/card.ts";
import {
  calendar,
  callsIn,
  hasSpark,
  isMarked,
  isMonth,
  notesOf,
  toolsOf,
  unexplained,
  warnedOf,
  weakestOf,
} from "../core/hook-figures.ts";
import type { Speech } from "../words/index.ts";
import type { Now, With } from "./actions.ts";
import { hookPeriod } from "./hook-period.ts";
import { button, line, readOnly } from "./parts.ts";
import {
  endsSaid,
  factsSaid,
  type Measured,
  placeSaid,
  ratedSince,
  restSaid,
  sinceSaid,
  slowSaid,
  toolSaid,
  unratedSaid,
  versionSaid,
  warningsSaid,
} from "./saying/figures.ts";
import { sparkline } from "./sparkline.ts";

const GRADES = [1, 2, 3, 4, 5] as const;
const LOW = 2;

const warns = (said: string): HTMLElement =>
  made("span", { role: "note", className: "amber" }, said);

const noted = ({ said, tone }: ActivityNote): HTMLElement =>
  tone === "warning" ? warns(said) : made("span", {}, said);

const dots = (grade: number): HTMLElement => {
  const all = made(
    "span",
    { className: grade <= LOW ? "dots low" : "dots", ariaHidden: "true" },
    ...GRADES.map((one) => made("i", { className: one <= grade ? "on" : "" })),
  );
  return all;
};

const section = (label: string, lines: readonly HTMLElement[]): HTMLElement[] =>
  lines.length > 0 ? [made("section", { ariaLabel: label }, made("h4", {}, label), ...lines)] : [];

function amiss({ hook: { trigger }, seats, figures }: Hooked, words: Speech): HTMLElement[] {
  if (!figures) return [];
  const warned = warningsSaid(warnedOf(figures.counted, trigger?.timeoutSeconds ?? 0), words);
  // What is registered is what runs, and the document says something newer.
  const isOlder = seats[0].state === "changed" && callsIn(figures.month) > 0;
  return [
    ...(isOlder ? [warns(words.t("hookMeterRunsOlder"))] : []),
    ...warned.map(warns),
    ...(warned.length > 0
      ? [made("span", { className: "only-you" }, words.t("hookMeterOnlyYou"))]
      : []),
  ];
}

function partsOf({ figures: { month } }: Measured): HTMLElement[] {
  const rows = month.parts.flatMap(({ name, score, said, advice }) => [
    made("span", {}, name),
    made("span", {}, String(score ?? "–")),
    made("span", {}, said, ...(advice ? [made("small", {}, "→ ", advice)] : [])),
  ]);
  return rows.length > 0 ? [made("div", { className: "parts" }, ...rows)] : [];
}

function versionsOf({ figures, words }: Measured): HTMLElement[] {
  const [latest] = figures.month.versions;
  return figures.counted.versions.map((one) => {
    const [named, grade, ran] = versionSaid(one, one.version === latest?.version, words);
    return made("p", {}, named, made("span", { className: "figures" }, " · ", grade), " · ", ran);
  });
}

function details(of: Measured): HTMLElement[] {
  const { figures, words } = of;
  const { month, counted } = figures;
  const { t } = words;
  const isUnchecked = counted.days.some((one) => (one.failed ?? 0) > 0);
  const unchecked = isUnchecked ? endsSaid(counted, words) : [];
  const { most, rest } = toolsOf(counted);
  const told = unexplained(month);
  const versions = versionsOf(of);
  return [
    ...partsOf(of),
    ...section(
      t("hookNotesLabel"),
      notesOf(month)
        .filter((one) => !told.includes(one))
        .map(({ said, tone }) => line(said, tone === "warning" ? "amber" : "")),
    ),
    ...section(t("hookMoreTools"), [
      ...most.map((one) => line(toolSaid(one, of))),
      ...(rest ? [line(restSaid(rest, words))] : []),
    ]),
    ...section(
      t("hookMoreSlowest"),
      counted.slowest.map((one) => line(slowSaid(one, of), "figures")),
    ),
    ...section(t("hookMoreUnchecked"), unchecked.length > 0 ? [line(unchecked.join(" · "))] : []),
    ...section(
      t("hookMeterBySeat"),
      counted.places.length > 1 ? counted.places.map((one) => line(placeSaid(one, words))) : [],
    ),
    ...section(t("hookMeterByVersion"), versions.length > 1 ? versions : []),
  ];
}

function gradeSaid(of: Measured): HTMLElement[] {
  const { figures, words } = of;
  const { score, versions } = figures.month;
  if (score === null) return [made("span", {}, unratedSaid(of))];
  const before = versions[1]?.score ?? null;
  const since = ratedSince(of);
  const beside = [
    ...(before === null ? [] : [words.fill("hookScoreBefore", String(before))]),
    ...(since === null ? [] : [since]),
  ];
  return [
    dots(score),
    made("span", { className: "name" }, words.fill("hookScoreOf", String(score))),
    ...beside.map((said) => made("small", {}, "· ", said)),
  ];
}

export function hookScore(tools: With) {
  const more = button("link", () => (fold.open ? fold.close() : fold.show(true)));
  const fold = tools.fold<true>(more.one);
  const label = made("dt");
  const [grade, weakest, notes, bars] = [made("span"), made("span"), made("span"), made("span")];
  const [remarks, ran, facts] = [made("span"), made("span"), made("span")];
  const period = hookPeriod(tools);
  grade.className = "grade";
  notes.className = "notes";
  remarks.className = "notes";
  bars.className = "bars";
  ran.className = "ran";
  const open = made("span", { className: "open" });
  const value = made("dd");
  const all = made("dd", { className: "details" });
  const one = made("div", { className: "score" });

  return (hook: Hooked, of: Measured, { rights, busy }: Now): HTMLElement => {
    const { figures, words } = of;
    const { month } = figures;
    const said = month.score === null ? null : (weakestOf(month.parts)?.said ?? null);
    const told = unexplained(month);
    const isOpen = fold.open !== null;
    const sparks = hasSpark(figures);
    say(label, words.t("hookScoreLabel"));
    readOnly(grade, gradeSaid(of));
    say(weakest, said ?? "");
    readOnly(remarks, told.map(noted));
    say(facts, `${factsSaid(of).join(" · ")} · `);
    place(ran, [
      facts,
      period(
        {
          since: sinceSaid(of),
          period: figures.period,
          isMarked: isMarked(figures),
          mayMark: rights.mark,
          busy,
        },
        words,
      ),
    ]);
    readOnly(
      bars,
      sparks
        ? [sparkline(calendar(figures), words.t(isMonth(figures) ? "hookSparkSaid" : "hookSparkDays"))]
        : [],
    );
    place(open, [
      sparks ? bars : null,
      more.draw({ label: words.t(isOpen ? "hookScoreLess" : "hookScoreMore"), expanded: isOpen }),
    ]);
    const warned = amiss(hook, words);
    readOnly(notes, warned);
    place(value, [
      grade,
      said ? weakest : null,
      told.length > 0 ? remarks : null,
      ran,
      open,
      warned.length > 0 ? notes : null,
    ]);
    if (isOpen) readOnly(all, details(of));
    place(one, [label, value, isOpen ? all : null]);
    return one;
  };
}
