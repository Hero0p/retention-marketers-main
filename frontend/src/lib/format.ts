const numberFmt = new Intl.NumberFormat();
const compactFmt = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

export const formatNumber = (n: number | null | undefined) => numberFmt.format(n ?? 0);

export const formatCompact = (n: number | null | undefined) =>
  (n ?? 0) < 10000 ? numberFmt.format(n ?? 0) : compactFmt.format(n ?? 0);

/** Percentage of part in whole, e.g. "42.5%". Returns "—" when whole is 0. */
export function formatPercent(part: number, whole: number, digits = 1): string {
  if (!whole) return "—";
  const pct = (part / whole) * 100;
  return `${pct.toFixed(pct >= 99.95 || pct === 0 ? 0 : digits)}%`;
}

export function ratio(part: number, whole: number): number {
  return whole ? Math.min(1, Math.max(0, part / whole)) : 0;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return "—";
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return "just now";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 7) return rtf.format(Math.round(diff / 86400), "day");
  return formatDate(iso);
}

export function initials(name: string | null | undefined, fallback = "?"): string {
  // Only words that start with a letter count (a phone number yields the fallback).
  const parts = (name || "").trim().split(/\s+/).filter((p) => /^\p{L}/u.test(p));
  if (parts.length === 0) return fallback;
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}
