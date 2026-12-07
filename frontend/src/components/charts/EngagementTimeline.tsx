import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartColors } from "@/lib/chartColors";
import { formatNumber } from "@/lib/format";
import { useThemeStore } from "@/store/themeStore";

export interface TimelinePoint {
  hour: number;
  delivered: number;
  read: number;
  replied: number;
}

const SERIES = [
  { key: "delivered", label: "Delivered" },
  { key: "read", label: "Read" },
  { key: "replied", label: "Replied" },
] as const;

const hourLabel = (h: number) => (h < 1 ? `${Math.round(h * 60)} min` : `${Number.isInteger(h) ? h : h.toFixed(1)} h`);

interface TooltipArgs {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: TimelinePoint }>;
}

interface EndLabelArgs {
  x?: number | string;
  y?: number | string;
  index?: number;
  value?: number | string | boolean | null;
}

/** Cumulative delivered / read / replied over the first 48 hours. */
export default function EngagementTimeline({ data }: { data: TimelinePoint[] }) {
  const isDark = useThemeStore((s) => s.isDark);
  const c = chartColors(isDark);
  const last = data.length - 1;

  const tooltip = ({ active, payload }: TooltipArgs) => {
    const p = payload?.[0]?.payload;
    if (!active || !p) return null;
    return (
      <div className="min-w-[160px] rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
        <p className="mb-1.5 font-medium">{hourLabel(p.hour)} after sending</p>
        {SERIES.map((s, i) => (
          <div key={s.key} className="flex items-center gap-2 py-0.5">
            <span className="h-0.5 w-3 rounded" style={{ backgroundColor: c.series[i] }} />
            <span className="flex-1 text-muted-foreground">{s.label}</span>
            <span className="tabular font-medium">{formatNumber(p[s.key])}</span>
          </div>
        ))}
      </div>
    );
  };

  // Direct label at the end of each line, so identity never relies on colour alone.
  const endLabel = (label: string) =>
    function EndLabel({ x, y, index, value }: EndLabelArgs) {
      if (index !== last) return null;
      return (
        <text x={Number(x) + 8} y={Number(y) + 4} fontSize={12} fill={c.axis}>
          {label} · {formatNumber(Number(value))}
        </text>
      );
    };

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1">
        {SERIES.map((s, i) => (
          <span key={s.key} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="h-0.5 w-3.5 rounded" style={{ backgroundColor: c.series[i] }} />
            {s.label}
          </span>
        ))}
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 118, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={c.grid} />
            <XAxis
              dataKey="hour"
              type="number"
              domain={[0, 48]}
              ticks={[0, 6, 12, 18, 24, 30, 36, 42, 48]}
              tickFormatter={(h: number) => `${h} h`}
              tick={{ fill: c.axis, fontSize: 11 }}
              axisLine={{ stroke: c.grid }}
              tickLine={false}
            />
            <YAxis tick={{ fill: c.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={44} tickFormatter={(v: number) => formatNumber(v)} />
            <Tooltip content={tooltip} cursor={{ stroke: c.axis, strokeDasharray: "3 3" }} />
            {SERIES.map((s, i) => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                stroke={c.series[i]}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, stroke: c.surface, strokeWidth: 2 }}
                isAnimationActive={false}
                label={endLabel(s.label)}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
