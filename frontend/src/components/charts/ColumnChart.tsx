import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartColors } from "@/lib/chartColors";
import { formatNumber, formatPercent } from "@/lib/format";
import { useThemeStore } from "@/store/themeStore";

interface Row {
  label: string;
  /** Compact axis label; the full `label` still shows in the tooltip. */
  short?: string;
  value: number;
}

interface TooltipArgs {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: Row }>;
}

/** Single-series column chart (one hue) with a per-column hover tooltip. */
export default function ColumnChart({ data, unit, total }: { data: Row[]; unit: string; total: number }) {
  const isDark = useThemeStore((s) => s.isDark);
  const c = chartColors(isDark);

  const tooltip = ({ active, payload }: TooltipArgs) => {
    const r = payload?.[0]?.payload;
    if (!active || !r) return null;
    return (
      <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
        <p className="font-medium">{r.label}</p>
        <p className="tabular text-muted-foreground">
          {formatNumber(r.value)} {unit} · {formatPercent(r.value, total)}
        </p>
      </div>
    );
  };

  return (
    <div className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data.map((r) => ({ ...r, tick: r.short ?? r.label }))} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey="tick" tick={{ fill: c.axis, fontSize: 11 }} axisLine={{ stroke: c.grid }} tickLine={false} interval={0} />
          <YAxis tick={{ fill: c.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
          <Tooltip content={tooltip} cursor={{ fill: c.grid, opacity: 0.45 }} />
          <Bar dataKey="value" fill={c.series[0]} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
