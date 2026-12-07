import { formatNumber, formatPercent, ratio } from "@/lib/format";

export interface FunnelStage {
  label: string;
  value: number;
}

/**
 * Engagement funnel as a meter list: each stage's bar is measured against the
 * first stage, in one hue; the figures carry the values, so no legend needed.
 */
export default function FunnelList({ stages }: { stages: FunnelStage[] }) {
  const base = stages[0]?.value ?? 0;
  return (
    <ol className="space-y-4">
      {stages.map((s, i) => {
        const prev = i > 0 ? stages[i - 1].value : null;
        return (
          <li key={s.label} className="group" title={`${s.label}: ${formatNumber(s.value)}`}>
            <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
              <span className="text-muted-foreground">{s.label}</span>
              <span className="flex items-baseline gap-2">
                <span className="tabular font-medium">{formatNumber(s.value)}</span>
                <span className="w-14 text-right tabular text-xs text-muted-foreground">
                  {i === 0 ? "100%" : formatPercent(s.value, base)}
                </span>
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded bg-muted">
              <div
                className="h-full rounded bg-primary/80 transition-[width] duration-500 group-hover:bg-primary"
                style={{ width: `${(base ? ratio(s.value, base) : 0) * 100}%`, minWidth: s.value > 0 ? 4 : 0 }}
              />
            </div>
            {prev !== null && prev > 0 && (
              <p className="mt-1 text-[11px] text-muted-foreground">{formatPercent(s.value, prev)} of previous step</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
