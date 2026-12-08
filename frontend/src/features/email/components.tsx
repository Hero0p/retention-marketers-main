import type { ElementType, ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check, CircleAlert, Eye, MessageSquareReply, MousePointerClick, Send } from "lucide-react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Alert } from "../../components/ui/feedback";
import { cn } from "@/lib/utils";
import { fillSample } from "./lib";
import type { EmailMessageStatus, EmailStatus } from "./types";

/** Renders the email HTML in a sandboxed iframe (no scripts), as a mail app would. */
export function EmailPreview({
  subject,
  bodyHtml,
  companyName,
  fromAddress,
  height = 520,
  className,
}: {
  subject: string;
  bodyHtml: string;
  companyName?: string;
  fromAddress?: string | null;
  height?: number;
  className?: string;
}) {
  const doc = `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"></head>
<body style="margin:0;padding:16px;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;">${fillSample(
    bodyHtml,
    companyName
  )}</body></html>`;
  return (
    <div className={cn("overflow-hidden rounded-lg border bg-card", className)}>
      <div className="space-y-0.5 border-b px-4 py-3 text-sm">
        <p className="truncate font-semibold">{fillSample(subject, companyName) || <span className="text-muted-foreground">No subject</span>}</p>
        <p className="truncate text-xs text-muted-foreground">
          From {companyName ?? "you"}
          {fromAddress ? ` <${fromAddress}>` : ""} · to Aditya Sharma
        </p>
      </div>
      <iframe title="Email preview" sandbox="allow-popups" srcDoc={doc} className="block w-full bg-[#f3f4f6]" style={{ height }} />
    </div>
  );
}

const STATUS: Record<EmailMessageStatus | "Replied", { tone: "neutral" | "info" | "success" | "danger" | "primary"; icon: ElementType }> = {
  Sent: { tone: "neutral", icon: Send },
  Opened: { tone: "info", icon: Eye },
  Clicked: { tone: "success", icon: MousePointerClick },
  Replied: { tone: "primary", icon: MessageSquareReply },
  Failed: { tone: "danger", icon: CircleAlert },
};

export function EmailStatusBadge({ status }: { status: string }) {
  const cfg = STATUS[status as keyof typeof STATUS] ?? { tone: "neutral" as const, icon: Check };
  const Icon = cfg.icon;
  return (
    <Badge tone={cfg.tone}>
      <Icon />
      {status}
    </Badge>
  );
}

/** Explains what still needs setting up. Renders nothing when all is set. */
export function EmailSetupAlerts({ status, show = ["smtp", "imap", "tracking"] }: { status: EmailStatus | null; show?: ("smtp" | "imap" | "tracking" | "ai")[] }) {
  if (!status) return null;
  const settingsLink = (
    <Button size="sm" variant="outline" asChild>
      <Link to="/email/settings">Open email settings</Link>
    </Button>
  );
  const items: { key: string; tone: "warning" | "info"; title: string; body: string; action?: ReactNode }[] = [];
  if (show.includes("smtp") && !status.smtp_configured)
    items.push({
      key: "smtp",
      tone: "warning",
      title: "Connect the mailbox you send from",
      body: "Connect your Gmail (or Outlook, Zoho…) in Email settings. It takes a minute and is tested before saving.",
      action: settingsLink,
    });
  if (show.includes("ai") && !status.ai_configured)
    items.push({
      key: "ai",
      tone: "warning",
      title: "AI assistant is not set up",
      body: "Add GROQ_API_KEY (free at console.groq.com) or ANTHROPIC_API_KEY to backend/.env and restart the backend. You can still write templates by hand.",
    });
  if (show.includes("imap") && status.smtp_configured && !status.imap_configured)
    items.push({
      key: "imap",
      tone: "info",
      title: "Reply tracking is off",
      body: "Turn on reply tracking for your mailbox in Email settings to see customer replies here.",
      action: settingsLink,
    });
  if (show.includes("tracking") && !status.tracking_enabled)
    items.push({
      key: "tracking",
      tone: "info",
      title: "Open & click tracking is off",
      body: "Set PUBLIC_BASE_URL in backend/.env to your public backend URL (e.g. your ngrok URL).",
    });
  if (items.length === 0) return null;
  return (
    <div className="space-y-2">
      {items.map((i) => (
        <Alert key={i.key} tone={i.tone} title={i.title} action={i.action}>
          {i.body}
        </Alert>
      ))}
    </div>
  );
}
