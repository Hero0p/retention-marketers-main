import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { CheckCheck, CircleAlert, CircleCheck, CircleDashed, CircleSlash, Clock, Loader2, Send, Check } from "lucide-react"
import { cn } from "@/lib/utils"
import type { CampaignStatus, MessageStatus } from "@/lib/types"

const badgeVariants = cva(
  "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium [&_svg]:size-3 [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        neutral: "border-border bg-muted text-muted-foreground",
        success: "border-success/20 bg-success/10 text-success",
        warning: "border-warning/25 bg-warning/10 text-warning",
        danger: "border-destructive/20 bg-destructive/10 text-destructive",
        info: "border-info/20 bg-info/10 text-info",
        primary: "border-primary/20 bg-primary/10 text-primary",
        outline: "border-border bg-transparent text-foreground",
      },
    },
    defaultVariants: { tone: "neutral" },
  }
)

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />
}

type Tone = NonNullable<BadgeProps["tone"]>

const CAMPAIGN_STATUS: Record<CampaignStatus, { tone: Tone; icon: React.ElementType }> = {
  Draft: { tone: "neutral", icon: CircleDashed },
  Running: { tone: "info", icon: Loader2 },
  Completed: { tone: "success", icon: CircleCheck },
  Failed: { tone: "danger", icon: CircleAlert },
  Stopped: { tone: "warning", icon: CircleSlash },
}

/** Status is always icon + label, never colour alone. */
function CampaignStatusBadge({ status, className }: { status: string; className?: string }) {
  const cfg = CAMPAIGN_STATUS[status as CampaignStatus] ?? { tone: "neutral" as Tone, icon: Clock }
  const Icon = cfg.icon
  return (
    <Badge tone={cfg.tone} className={className}>
      <Icon className={status === "Running" ? "animate-spin" : undefined} />
      {status}
    </Badge>
  )
}

const MESSAGE_STATUS: Record<MessageStatus, { tone: Tone; icon: React.ElementType }> = {
  Sent: { tone: "neutral", icon: Check },
  Delivered: { tone: "info", icon: CheckCheck },
  Read: { tone: "success", icon: CheckCheck },
  Failed: { tone: "danger", icon: CircleAlert },
}

function MessageStatusBadge({ status }: { status: string }) {
  const cfg = MESSAGE_STATUS[status as MessageStatus] ?? { tone: "neutral" as Tone, icon: Send }
  const Icon = cfg.icon
  return (
    <Badge tone={cfg.tone}>
      <Icon />
      {status}
    </Badge>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export { Badge, badgeVariants, CampaignStatusBadge, MessageStatusBadge }
