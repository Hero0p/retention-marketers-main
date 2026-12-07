import * as React from "react"
import { AlertTriangle, Info, CircleCheck, CircleAlert } from "lucide-react"
import { cn } from "@/lib/utils"
import { initials } from "@/lib/format"

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("animate-pulse rounded-md bg-muted", className)} {...props} />
}

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: React.ElementType
  title: string
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full border bg-muted/60">
        <Icon className="h-5 w-5 text-muted-foreground" />
      </div>
      <h3 className="text-sm font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

const ALERT_TONES = {
  info: { cls: "border-info/25 bg-info/5", icon: Info, iconCls: "text-info" },
  warning: { cls: "border-warning/30 bg-warning/5", icon: AlertTriangle, iconCls: "text-warning" },
  danger: { cls: "border-destructive/25 bg-destructive/5", icon: CircleAlert, iconCls: "text-destructive" },
  success: { cls: "border-success/25 bg-success/5", icon: CircleCheck, iconCls: "text-success" },
}

function Alert({
  tone = "info",
  title,
  children,
  action,
  className,
}: {
  tone?: keyof typeof ALERT_TONES
  title?: React.ReactNode
  children?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  const t = ALERT_TONES[tone]
  const Icon = t.icon
  return (
    <div role="status" className={cn("flex gap-3 rounded-lg border p-3.5 text-sm", t.cls, className)}>
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", t.iconCls)} />
      <div className="min-w-0 flex-1 space-y-0.5">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className="break-words text-muted-foreground">{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  )
}

function Avatar({ name, className }: { name: string | null | undefined; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary",
        className
      )}
      aria-hidden
    >
      {initials(name, "#")}
    </span>
  )
}

/** A thin single-hue progress meter. */
function Meter({ value, className, label }: { value: number; className?: string; label?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100)
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </div>
  )
}

export { Skeleton, EmptyState, Alert, Avatar, Meter }
