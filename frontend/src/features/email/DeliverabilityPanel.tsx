import { useEffect, useState } from "react";
import { Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { getErrorMessage } from "../../lib/errors";
import { cn } from "@/lib/utils";
import { emailApi } from "./api";
import type { SpamCheckResult } from "./types";

const VERDICT = {
  good: { tone: "success", label: "Likely inbox" },
  fair: { tone: "warning", label: "Could hit Promotions / spam" },
  poor: { tone: "danger", label: "Likely spam" },
} as const;

const LEVEL_DOT = { high: "bg-destructive", medium: "bg-warning", low: "bg-muted-foreground/50" } as const;

/**
 * Live "will this land in spam?" score for the template being edited, plus a
 * "send a test" box to see where it really lands. Backend: spam_check.py.
 */
export default function DeliverabilityPanel({
  subject,
  bodyHtml,
  fromAddress,
  canSend,
}: {
  subject: string;
  bodyHtml: string;
  fromAddress?: string | null;
  canSend: boolean;
}) {
  const [result, setResult] = useState<SpamCheckResult | null>(null);
  const [testTo, setTestTo] = useState("");
  const [sending, setSending] = useState(false);
  const empty = !subject.trim() && !bodyHtml.trim();

  // Re-check shortly after the user (or the AI) stops changing the template.
  useEffect(() => {
    if (empty) return;
    let ignore = false;
    const timer = setTimeout(() => {
      emailApi.spamCheck({ subject, body_html: bodyHtml }).then(
        (r) => !ignore && setResult(r),
        () => undefined // a failed check shouldn't interrupt editing
      );
    }, 600);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [subject, bodyHtml, empty]);

  const sendTest = async () => {
    if (!subject.trim() || !bodyHtml.trim()) {
      toast.error("Add a subject and the email body first");
      return;
    }
    try {
      setSending(true);
      const r = await emailApi.testSend({ subject, body_html: bodyHtml, to_email: testTo.trim() || undefined });
      toast.success(r.message, { description: "Check which tab it lands in: Primary, Promotions or Spam." });
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to send test email"));
    } finally {
      setSending(false);
    }
  };

  const shown = empty ? null : result;
  const verdict = shown ? VERDICT[shown.verdict] : null;

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-2 text-sm font-medium">
          <ShieldCheck className="h-4 w-4 text-muted-foreground" /> Deliverability check
        </p>
        {shown && verdict && (
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "text-lg font-semibold tabular-nums",
                shown.verdict === "good" ? "text-success" : shown.verdict === "fair" ? "text-warning" : "text-destructive"
              )}
            >
              {shown.score}
              <span className="text-xs font-normal text-muted-foreground">/100</span>
            </span>
            <Badge tone={verdict.tone}>{verdict.label}</Badge>
          </div>
        )}
      </div>

      {!shown ? (
        <p className="text-xs text-muted-foreground">Write or generate an email to see its spam score.</p>
      ) : shown.issues.length === 0 ? (
        <p className="text-sm text-success">No spam signals found. Send yourself a test to confirm it lands in Primary.</p>
      ) : (
        <ul className="space-y-2">
          {shown.issues.map((i) => (
            <li key={i.title} className="flex gap-2.5 text-sm">
              <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", LEVEL_DOT[i.level])} aria-label={`${i.level} impact`} />
              <span>
                <span className="font-medium">{i.title}</span>
                <span className="block text-xs text-muted-foreground">{i.fix}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {shown && (
        <p className="text-xs text-muted-foreground">
          {shown.word_count} words · {shown.link_count} link(s) · {shown.image_count} image(s). Tip: ask the assistant to
          “fix the deliverability issues”.
        </p>
      )}

      <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row">
        <Input
          type="email"
          value={testTo}
          onChange={(e) => setTestTo(e.target.value)}
          placeholder={fromAddress ? `Send a test to… (default: ${fromAddress})` : "Send a test to…"}
          aria-label="Test email address"
          disabled={!canSend}
        />
        <Button type="button" variant="outline" onClick={sendTest} loading={sending} disabled={!canSend} className="shrink-0">
          <Send /> Send test
        </Button>
      </div>
      {!canSend && <p className="text-xs text-muted-foreground">Set up SMTP in backend/.env to send test emails.</p>}
    </div>
  );
}
