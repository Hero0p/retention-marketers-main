import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartColors } from "@/lib/chartColors";
import { formatNumber, formatPercent } from "@/lib/format";
import type { CampaignPerformance } from "@/lib/types";
import { useThemeStore } from "@/store/themeStore";

interface Row {
  name: string;
  read: number;
  delivered: number; // delivered, not read
  sent: number; // sent, not delivered
  failed: number;
  total: number;
}

const SERIES = [
  { key: "read", label: "Read" },
  { key: "delivered", label: "Delivered" },
  { key: "sent", label: "Sent" },
  { key: "failed", label: "Failed" },
] as const;

function truncate(s: string, n = 18) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

interface TooltipArgs {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: Row }>;
}

/**
 * Stacked horizontal bars – one bar per campaign on a shared axis, split into
 * exclusive outcomes. Ordinal blue for Sent → Delivered → Read, status red for
 * Failed. Legend always present (4 series) + per-bar hover tooltip.
 */
export default function CampaignPerformanceChart({ data }: { data: CampaignPerformance[] }) {
  const isDark = useThemeStore((s) => s.isDark);
  const c = chartColors(isDark);
  const colors: Record<(typeof SERIES)[number]["key"], string> = {
    read: c.read,
    delivered: c.delivered,
    sent: c.sent,
    failed: c.failed,
  };

  const rows: Row[] = [...data].reverse().map((d) => ({
    name: d.campaign_name,
    read: d.read,
    delivered: Math.max(0, d.delivered - d.read),
    sent: Math.max(0, d.sent - d.delivered),
    failed: d.failed,
    total: d.sent + d.failed,
  }));

  const renderTooltip = ({ active, payload }: TooltipArgs) => {
    const row = payload?.[0]?.payload;
    if (!active || !row) return null;
    return (
      <div className="min-w-[180px] rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
        <p className="mb-1.5 font-medium">{row.name}</p>
        {SERIES.map((s) => (
          <div key={s.key} className="flex items-center gap-2 py-0.5">
            <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: colors[s.key] }} />
            <span className="flex-1 text-muted-foreground">{s.label}</span>
            <span className="tabular font-medium">{formatNumber(row[s.key])}</span>
            <span className="w-10 text-right tabular text-muted-foreground">{formatPercent(row[s.key], row.total, 0)}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1">
        {SERIES.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colors[s.key] }} />
            {s.label}
          </span>
        ))}
      </div>
      <div style={{ height: Math.max(240, rows.length * 52 + 40) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barCategoryGap="28%">
            <CartesianGrid horizontal={false} stroke={c.grid} />
            <XAxis
              type="number"
              allowDecimals={false}
              tick={{ fill: c.axis, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={150}
              // Single-line labels (Recharts would otherwise wrap them); full name on hover.
              tick={(props: { x: number | string; y: number | string; payload: { value: string } }) => (
                <text x={props.x} y={props.y} dy={4} textAnchor="end" fill={c.axis} fontSize={12}>
                  <title>{props.payload.value}</title>
                  {truncate(props.payload.value, 20)}
                </text>
              )}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip cursor={{ fill: c.grid, opacity: 0.5 }} content={renderTooltip} />
            {SERIES.map((s) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label}
                stackId="outcome"
                fill={colors[s.key]}
                stroke={c.surface}
                strokeWidth={2}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
