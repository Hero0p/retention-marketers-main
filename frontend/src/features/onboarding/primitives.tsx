/**
 * Building blocks for the guide "video". Every scene is drawn on a fixed
 * 640×360 stage and animated from `t` (milliseconds since the scene started),
 * so pausing, seeking and replaying are exact – no timers inside scenes.
 */
import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";

import { easeInOut, progress, type CursorKey } from "./anim";

/** Fades / slides its children in once `t` reaches `at`. */
export function Appear({
  t,
  at,
  from = "up",
  className,
  style,
  children,
}: {
  t: number;
  at: number;
  from?: "up" | "down" | "left" | "right" | "scale" | "none";
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const on = t >= at;
  const hidden = {
    up: "translateY(10px)",
    down: "translateY(-10px)",
    left: "translateX(-14px)",
    right: "translateX(14px)",
    scale: "scale(0.85)",
    none: "none",
  }[from];
  return (
    <div
      className={cn("transition-all duration-500 ease-out", className)}
      style={{ ...style, opacity: on ? 1 : 0, transform: on ? "none" : hidden }}
    >
      {children}
    </div>
  );
}

/** Where the current positioning box sits on the stage (Frame content starts at 120, 22). */
const StageOrigin = createContext({ x: 0, y: 0 });

/** A mouse pointer that glides between key points (stage coordinates) and "clicks" (ripple) where asked. */
export function Cursor({ t, path }: { t: number; path: CursorKey[] }) {
  const origin = useContext(StageOrigin);
  if (path.length === 0 || t < path[0].at - 300) return null;
  let x = path[0].x;
  let y = path[0].y;
  for (let i = 0; i < path.length; i++) {
    const k = path[i];
    const next = path[i + 1];
    if (t >= k.at) {
      x = k.x;
      y = k.y;
      if (next && t < next.at) {
        // travel during the last 900ms before the next key point
        const p = easeInOut(progress(t, Math.max(k.at, next.at - 900), Math.min(900, next.at - k.at)));
        x = k.x + (next.x - k.x) * p;
        y = k.y + (next.y - k.y) * p;
      }
    }
  }
  const clicking = path.find((k) => k.click && t >= k.at && t < k.at + 450);
  return (
    <div className="pointer-events-none absolute left-0 top-0 z-40" style={{ transform: `translate(${x - origin.x}px, ${y - origin.y}px)` }}>
      {clicking && (
        <span
          className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-primary/40"
          style={{ transform: `scale(${1 + progress(t, clicking.at, 450) * 1.2})`, opacity: 1 - progress(t, clicking.at, 450) }}
        />
      )}
      <svg width="18" height="18" viewBox="0 0 24 24" className="drop-shadow-md" style={{ transform: clicking ? "scale(0.88)" : "none" }}>
        <path d="M4 2l15 11.5-6.6 1.2 3.9 7.3-2.9 1.5-3.9-7.4L4 21z" fill="white" stroke="black" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

const NAV = [
  { key: "dashboard", label: "Dashboard" },
  { key: "contacts", label: "Contacts" },
  { key: "campaigns", label: "Email campaigns" },
  { key: "templates", label: "Email templates (AI)" },
  { key: "settings", label: "Email settings" },
  { key: "whatsapp", label: "WhatsApp" },
] as const;

export type NavKey = (typeof NAV)[number]["key"];

/** A miniature copy of the dashboard: browser bar, sidebar (with the current page highlighted), content. */
export function Frame({ active, title, children }: { active: NavKey; title: string; children: ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col bg-background text-foreground">
      <div className="flex h-[22px] shrink-0 items-center gap-1.5 border-b bg-muted/60 px-2.5">
        <span className="h-2 w-2 rounded-full bg-red-400" />
        <span className="h-2 w-2 rounded-full bg-amber-400" />
        <span className="h-2 w-2 rounded-full bg-green-400" />
        <span className="ml-3 h-3.5 flex-1 rounded bg-card text-[8px] leading-[14px] text-muted-foreground"> app.retentionmarketers.in</span>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="w-[120px] shrink-0 space-y-0.5 border-r bg-card px-1.5 py-2">
          <div className="mb-2 flex items-center gap-1 px-1.5 text-[9px] font-bold">
            <span className="h-3 w-3 rounded bg-primary" /> Retention
          </div>
          {NAV.map((n) => (
            <div
              key={n.key}
              className={cn(
                "rounded px-1.5 py-1 text-[8.5px] font-medium",
                n.key === active ? "bg-primary/10 text-primary" : "text-muted-foreground"
              )}
            >
              {n.label}
            </div>
          ))}
        </div>
        <div className="relative min-w-0 flex-1 p-3">
          <p className="mb-2 text-[13px] font-semibold">{title}</p>
          <StageOrigin.Provider value={{ x: 120, y: 22 }}>{children}</StageOrigin.Provider>
        </div>
      </div>
    </div>
  );
}

/** A small text field mock. */
export function FakeInput({ label, value, placeholder, focused, className }: { label?: string; value: string; placeholder?: string; focused?: boolean; className?: string }) {
  return (
    <div className={className}>
      {label && <p className="mb-0.5 text-[8px] font-medium text-muted-foreground">{label}</p>}
      <div className={cn("flex h-[20px] items-center rounded border bg-card px-1.5 text-[9px]", focused && "border-primary ring-1 ring-primary/30")}>
        {value ? <span className="truncate">{value}</span> : <span className="text-muted-foreground/70">{placeholder}</span>}
        {focused && <span className="ml-px h-2.5 w-px animate-pulse bg-foreground" />}
      </div>
    </div>
  );
}

export function FakeButton({ children, variant = "primary", className, style }: { children: ReactNode; variant?: "primary" | "outline"; className?: string; style?: CSSProperties }) {
  return (
    <div
      className={cn(
        "inline-flex h-[20px] items-center justify-center gap-1 whitespace-nowrap rounded px-2 text-[9px] font-medium",
        variant === "primary" ? "bg-primary text-primary-foreground" : "border bg-card",
        className
      )}
      style={style}
    >
      {children}
    </div>
  );
}

export function Toast({ t, at, until = Infinity, children }: { t: number; at: number; until?: number; children: ReactNode }) {
  const on = t >= at && t < until;
  return (
    <div
      className="absolute bottom-3 right-3 z-30 flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-[9px] font-medium shadow-lg transition-all duration-300"
      style={{ opacity: on ? 1 : 0, transform: on ? "none" : "translateY(8px)" }}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-success" />
      {children}
    </div>
  );
}
