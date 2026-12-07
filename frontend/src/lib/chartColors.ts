/**
 * Chart roles. Mirrors the --chart-* CSS tokens in index.css (SVG presentation
 * attributes can't read CSS variables, so charts take hex from here).
 * Sent → Delivered → Read is an ordinal blue ramp (validated light & dark);
 * Failed uses the reserved status-critical red and always ships with a label.
 */
export interface ChartColors {
  sent: string;
  delivered: string;
  read: string;
  failed: string;
  pending: string;
  grid: string;
  axis: string;
  surface: string;
  /** Categorical slots for separate lines (validated all-pairs, both themes). */
  series: [string, string, string];
}

const LIGHT: ChartColors = {
  sent: "#86b6ef",
  delivered: "#3987e5",
  read: "#1c5cab",
  failed: "#d03b3b",
  pending: "#e5e7eb",
  grid: "#e5e7eb",
  axis: "#6b7280",
  surface: "#ffffff",
  series: ["#2a78d6", "#eb6834", "#1baf7a"],
};

const DARK: ChartColors = {
  sent: "#256abf",
  delivered: "#5598e7",
  read: "#9ec5f4",
  failed: "#d03b3b",
  pending: "#2a2f37",
  grid: "#262b33",
  axis: "#9aa1ad",
  surface: "#15181d",
  series: ["#3987e5", "#d95926", "#199e70"],
};

export const chartColors = (isDark: boolean): ChartColors => (isDark ? DARK : LIGHT);
