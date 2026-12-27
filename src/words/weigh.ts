import type { Speech } from "./index.ts";

export const weigh = (bytes: number, { locale }: Pick<Speech, "locale">): string => {
  if (!Number.isFinite(bytes)) return "—";
  const units = ["B", "kB", "MB", "GB", "TB"];
  let step = 0;
  let left = Math.max(0, bytes);
  while (left >= 1000 && step < units.length - 1) {
    left /= 1000;
    step += 1;
  }
  if (step === 0) return `${Math.round(left)} ${units[step]}`;
  // Rounding to one decimal can reach the next unit, and «1000.0 kB» reads a step behind.
  if (Number(left.toFixed(1)) >= 1000 && step < units.length - 1) {
    left /= 1000;
    step += 1;
  }
  const said = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    useGrouping: false,
  });
  return `${said.format(left)} ${units[step]}`;
};
