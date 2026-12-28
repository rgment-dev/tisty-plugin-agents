import { drawn, icon } from "../../sdk/draw.ts";

const side = (one: SVGSVGElement, size: number) => {
  one.setAttribute("width", String(size));
  one.setAttribute("height", String(size));
  return one;
};
const circle = (cx: string, r = "1") => drawn("circle", { cx, cy: "12", r });
const box = (x: string, y: string, width: string, height: string, rx: string) =>
  drawn("rect", { x, y, width, height, rx });

const ICONS = {
  done: () => icon(circle("12", "10"), "m9 12 2 2 4-4"),
  refresh: () =>
    icon(
      "M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8",
      "M3 3v5h5",
      "M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16",
      "M16 16h5v5",
    ),
  pause: () => icon(box("14", "3", "5", "18", "1"), box("5", "3", "5", "18", "1")),
  alert: () =>
    icon(
      "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3",
      "M12 9v4",
      "M12 17h.01",
    ),
  lock: () => icon(box("3", "11", "18", "11", "2"), "M7 11V7a5 5 0 0 1 10 0v4"),
  copy: () =>
    icon(box("8", "8", "14", "14", "2"), "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"),
  pencil: () =>
    icon(
      "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
      "m15 5 4 4",
    ),
  close: () => icon("M18 6 6 18", "m6 6 12 12"),
  more: () => icon(circle("12"), circle("19"), circle("5")),
  history: () => icon("M5 22h14", "M5 2h14", "M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22", "M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"),
  link: () => icon("M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71", "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"),
  robot: () => icon("M12 8V4H8", drawn("rect", {"width":"16","height":"12","x":"4","y":"8","rx":"2"}), "M2 14h2", "M20 14h2", "M15 13v2", "M9 13v2"),
  wand: () => icon("m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72", "m14 7 3 3", "M5 6v4", "M19 14v4", "M10 2v2", "M7 8H3", "M21 16h-4", "M11 3H9"),
  hook: () => icon("m17.586 11.414-5.93 5.93a1 1 0 0 1-8-8l3.137-3.137a.707.707 0 0 1 1.207.5V10", "M20.414 8.586 22 7", drawn("circle", {"cx":"19","cy":"10","r":"2"})),
  rules: () => icon("M16 5H3", "M16 12H3", "M11 19H3", "m15 18 2 2 4-4"),
  brain: () => icon("M12 18V5", "M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4", "M17.598 6.5A3 3 0 1 0 12 5a3 3 0 1 0-5.598 1.5", "M17.997 5.125a4 4 0 0 1 2.526 5.77", "M18 18a4 4 0 0 0 2-7.464", "M19.967 17.483A4 4 0 1 1 12 18a4 4 0 1 1-7.967-.517", "M6 18a4 4 0 0 1-2-7.464", "M6.003 5.125a4 4 0 0 0-2.526 5.77"),
  plus: () => icon("M5 12h14", "M12 5v14"),
  down: () => icon("m6 9 6 6 6-6"),
  tick: () => icon("M20 6 9 17l-5-5"),
  page: () => icon("M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z", "M14 2v5a1 1 0 0 0 1 1h5", "M10 9H8", "M16 13H8", "M16 17H8"),
} as const;

export type Icon = keyof typeof ICONS;

/** One of Lucide's icons, as tall as `size` pixels. */
export const glyph = (name: Icon, size: number): SVGSVGElement => side(ICONS[name](), size);
