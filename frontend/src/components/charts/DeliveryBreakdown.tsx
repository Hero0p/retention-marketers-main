import { useState } from "react";
import { chartColors } from "@/lib/chartColors";
import { formatNumber, formatPercent } from "@/lib/format";
import { useThemeStore } from "@/store/themeStore";

export interface DeliveryCounts {
  sent: number; // includes delivered + read
  delivered: number; // includes read
  read: number;
  failed: number;
  total: number; // audience size
}

/**
 * Part-to-whole of one campaign's audience: a thin segmented bar, with a list
 * of figures beside it (swatch + name + count + share). Exclusive segments:
 * Read · Delivered (not read) · Sent (not delivered) · Failed · Pending.
 */
export default function DeliveryBreakdown({ counts }: { counts: DeliveryCounts }) {
  const isDark = useThemeStore((s) => s.isDark);
  const c = chartColors(isDark);
  const [hover, setHover] = useState<string | null>(null);

  const pending = Math.max(0, counts.total - counts.sent - counts.failed);
  const segments = [
    { key: "read", label: "Read", value: counts.read, color: c.read },
    { key: "delivered", label: "Delivered, not read", value: counts.delivered - counts.read, color: c.delivered },
    { key: "sent", label: "Sent, not delivered", value: counts.sent - counts.delivered, color: c.sent },
    { key: "failed", label: "Failed", value: counts.failed, color: c.failed },
    { key: "pending", label: "Pending", value: pending, color: c.pending },
  ];
  const whole = Math.max(1, segments.reduce((a, s) => a + s.value, 0));
  const visible = segments.filter((s) => s.value > 0);
  const hovered = segments.find((s) => s.key === hover);

  return (
    <div className="space-y-4">
      <div className="relative">
        <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded" role="img" aria-label="Delivery breakdown">
          {visible.length === 0 ? (
            <div className="h-full w-full rounded bg-muted" />
          ) : (
            visible.map((s) => (
              <div
                key={s.key}
                className="h-full min-w-[3px] transition-opacity first:rounded-l last:rounded-r"
                style={{
                  width: `${(s.value / whole) * 100}%`,
                  backgroundColor: s.color,
                  opacity: hover && hover !== s.key ? 0.4 : 1,
                }}
                onMouseEnter={() => setHover(s.key)}
                onMouseLeave={() => setHover(null)}
              />
            ))
          )}
        </div>
        {hovered && (
          <div className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs shadow-md">
            <span className="font-medium">{hovered.label}</span>
            <span className="ml-2 tabular text-muted-foreground">
              {formatNumber(hovered.value)} · {formatPercent(hovered.value, whole)}
            </span>
          </div>
        )}
      </div>
      <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {segments.map((s) => (
          <li
            key={s.key}
            className="flex items-center gap-2 text-sm"
            onMouseEnter={() => setHover(s.key)}
            onMouseLeave={() => setHover(null)}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: s.color }} />
            <span className="flex-1 truncate text-muted-foreground">{s.label}</span>
            <span className="tabular font-medium">{formatNumber(s.value)}</span>
            <span className="w-12 text-right tabular text-xs text-muted-foreground">{formatPercent(s.value, whole)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
