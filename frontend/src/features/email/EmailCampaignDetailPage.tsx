import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CircleAlert, Eye, Inbox, MailCheck, MessageSquareReply, MousePointerClick, Play, RefreshCw, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "../../components/PageHeader";
import StatCard from "../../components/StatCard";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeading } from "../../components/ui/card";
import { CampaignStatusBadge } from "../../components/ui/badge";
import { ConfirmDialog } from "../../components/ui/dialog";
import { Alert, Avatar, EmptyState, Meter, Skeleton } from "../../components/ui/feedback";
import { Table, TBody, TD, TH, THead, TR } from "../../components/ui/table";
import { getErrorMessage } from "../../lib/errors";
import { formatDateTime, formatNumber, formatPercent, formatRelative, ratio } from "../../lib/format";
import { useAsyncData } from "../../lib/useAsyncData";
import { useAuthStore } from "../../store/authStore";
import { emailApi } from "./api";
import { EmailPreview, EmailSetupAlerts, EmailStatusBadge } from "./components";
import { useEmailStatus } from "./lib";
import type { EmailTemplate } from "./types";

type Action = "start" | "stop" | "delete" | null;

export default function EmailCampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const companyName = useAuthStore((s) => s.user?.company_name) || "Your company";
  const status = useEmailStatus();
  const [action, setAction] = useState<Action>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [template, setTemplate] = useState<EmailTemplate | null>(null);

  const loader = useCallback(async () => {
    const cid = id!;
    const [campaign, messages, replies] = await Promise.all([
      emailApi.getCampaign(cid),
      emailApi.getMessages(cid),
      emailApi.getReplies(cid),
    ]);
    return { campaign, messages, replies };
  }, [id]);
  const { data, loading, error, reload, refreshSilently } = useAsyncData(loader);
  const campaign = data?.campaign ?? null;
  const messages = useMemo(() => data?.messages ?? [], [data]);
  const replies = data?.replies ?? [];
  const s = campaign?.stats;

  useEffect(() => {
    if (!error) return;
    toast.error(getErrorMessage(error, "Failed to load campaign"));
    navigate("/email/campaigns");
  }, [error, navigate]);

  const templateId = campaign?.template_id;
  useEffect(() => {
    if (!templateId) return;
    let ignore = false;
    emailApi.getTemplates().then(
      (all) => !ignore && setTemplate(all.find((t) => t.id === templateId) ?? null),
      () => undefined
    );
    return () => {
      ignore = true;
    };
  }, [templateId]);

  // Live updates: fast while sending, then keep watching for opens, clicks and replies.
  const running = campaign?.status === "Running";
  const isDraft = campaign?.status === "Draft";
  useEffect(() => {
    if (isDraft) return;
    const t = setInterval(refreshSilently, running ? 2000 : 5000);
    return () => clearInterval(t);
  }, [running, isDraft, refreshSilently]);

  const topError = useMemo(() => {
    const counts = new Map<string, number>();
    messages.forEach((m) => m.status === "Failed" && m.error_reason && counts.set(m.error_reason, (counts.get(m.error_reason) ?? 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }, [messages]);

  const runAction = async () => {
    if (!id || !action) return;
    try {
      setBusy(true);
      if (action === "start") toast.success((await emailApi.startCampaign(id)).message);
      else if (action === "stop") {
        await emailApi.stopCampaign(id);
        toast.success("Campaign stopped");
      } else {
        await emailApi.deleteCampaign(id);
        toast.success("Campaign deleted");
        navigate("/email/campaigns");
        return;
      }
      setAction(null);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setAction(null);
    } finally {
      setBusy(false);
    }
  };

  const checkReplies = async () => {
    try {
      setChecking(true);
      toast.success((await emailApi.checkInbox()).message);
      refreshSilently();
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't check for replies"));
    } finally {
      setChecking(false);
    }
  };

  if (loading && !campaign) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }
  if (!campaign) return null;

  const sent = s?.sent ?? 0;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link to="/email/campaigns" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3 w-3" /> Email campaigns
          </Link>
        }
        title={
          <span className="flex items-center gap-3">
            <span className="truncate">{campaign.name}</span>
            <CampaignStatusBadge status={campaign.status} />
          </span>
        }
        description={
          campaign.sent_at
            ? `Started ${formatDateTime(campaign.sent_at)} · ${formatNumber(campaign.total_contacts)} recipient(s)`
            : `Draft · ${formatNumber(status?.contacts_with_email ?? 0)} contact(s) with an email address will receive it`
        }
        actions={
          <>
            {!isDraft && status?.imap_configured && (
              <Button variant="outline" onClick={checkReplies} loading={checking}>
                <Inbox /> Check replies
              </Button>
            )}
            <Button variant="outline" size="icon" onClick={reload} aria-label="Refresh">
              <RefreshCw />
            </Button>
            {isDraft && (
              <Button onClick={() => setAction("start")}>
                <Play /> Send emails
              </Button>
            )}
            {running && (
              <Button variant="outline" onClick={() => setAction("stop")}>
                <Square /> Stop
              </Button>
            )}
            <Button variant="ghost-destructive" size="icon" disabled={running} onClick={() => setAction("delete")} aria-label="Delete campaign">
              <Trash2 />
            </Button>
          </>
        }
      />

      {isDraft && <EmailSetupAlerts status={status} />}

      {topError && (
        <Alert tone="danger" title="Some emails could not be sent">
          {topError}
        </Alert>
      )}

      {running && (
        <Card className="p-4">
          <div className="mb-2 flex justify-between text-sm">
            <span className="font-medium">Sending…</span>
            <span className="tabular text-muted-foreground">
              {formatNumber(s?.processed ?? 0)} / {formatNumber(campaign.total_contacts)}
            </span>
          </div>
          <Meter value={ratio(s?.processed ?? 0, campaign.total_contacts)} label="Send progress" />
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Sent" icon={MailCheck} value={formatNumber(sent)} hint={`${formatPercent(sent, campaign.total_contacts)} of audience`} />
        <StatCard label="Opened" icon={Eye} value={campaign.track_engagement ? formatNumber(s?.opened) : "—"} hint={campaign.track_engagement ? `${formatPercent(s?.opened ?? 0, sent)} open rate` : "Tracking off (better delivery)"} />
        <StatCard label="Clicked" icon={MousePointerClick} value={campaign.track_engagement ? formatNumber(s?.clicked) : "—"} hint={campaign.track_engagement ? `${formatPercent(s?.clicked ?? 0, sent)} click rate` : "Tracking off (better delivery)"} />
        <StatCard label="Replied" icon={MessageSquareReply} value={formatNumber(s?.replied)} hint={`${formatPercent(s?.replied ?? 0, sent)} reply rate`} />
        <StatCard label="Failed" icon={CircleAlert} value={formatNumber(s?.failed)} hint={`${formatPercent(s?.failed ?? 0, s?.processed ?? 0)} of attempts`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeading title="Recipients" description={`${formatNumber(messages.length)} email(s)`} />
            {messages.length === 0 ? (
              <EmptyState icon={MailCheck} title={isDraft ? "Not sent yet" : "Preparing…"} description={isDraft ? "Click “Send emails” to start." : undefined} />
            ) : (
              <Table>
                <THead>
                  <tr>
                    <TH>Recipient</TH>
                    <TH>Status</TH>
                    <TH className="hidden md:table-cell">Activity</TH>
                  </tr>
                </THead>
                <TBody>
                  {messages.map((m) => (
                    <TR key={m.id}>
                      <TD>
                        <div className="flex items-center gap-3">
                          <Avatar name={m.contact_name || m.to_email} />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{m.contact_name || "—"}</p>
                            <p className="truncate text-xs text-muted-foreground">{m.to_email}</p>
                          </div>
                        </div>
                      </TD>
                      <TD>
                        <div className="flex flex-wrap gap-1">
                          <EmailStatusBadge status={m.status} />
                          {m.replied_at && <EmailStatusBadge status="Replied" />}
                        </div>
                      </TD>
                      <TD className="hidden text-xs text-muted-foreground md:table-cell">
                        {m.status === "Failed" ? (
                          <span className="text-destructive">{m.error_reason}</span>
                        ) : (
                          <ul className="space-y-0.5">
                            {m.sent_at && <li>Sent {formatRelative(m.sent_at)}</li>}
                            {m.opened_at && <li>Opened {formatRelative(m.opened_at)}</li>}
                            {m.clicked_at && <li>Clicked {formatRelative(m.clicked_at)}</li>}
                            {m.replied_at && <li>Replied {formatRelative(m.replied_at)}</li>}
                          </ul>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </Card>

          <Card>
            <CardHeading
              title="Replies"
              description={status?.imap_configured ? "Checked automatically every few seconds" : "Reply tracking is off (IMAP not configured)"}
            />
            <CardContent className="space-y-3">
              {replies.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No replies yet.</p>
              ) : (
                replies.map((r) => (
                  <div key={r.id} className="rounded-lg border p-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="truncate text-sm font-medium">
                        {r.from_name || r.from_email} <span className="font-normal text-muted-foreground">{r.from_name ? `<${r.from_email}>` : ""}</span>
                      </p>
                      <span className="shrink-0 text-xs text-muted-foreground">{formatRelative(r.received_at)}</span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm">{r.body || <span className="italic text-muted-foreground">(empty reply)</span>}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeading title="Email" description={template ? template.name : "Template deleted"} />
          <CardContent>
            {template ? (
              <EmailPreview subject={template.subject} bodyHtml={template.body_html} companyName={companyName} fromAddress={status?.from_address} height={600} />
            ) : (
              <p className="text-sm text-muted-foreground">The template for this campaign no longer exists.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={action === "start"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Send this email?"
        description={`“${campaign.name}” will be emailed to ${formatNumber(status?.contacts_with_email ?? 0)} contact(s). This can't be undone.`}
        confirmLabel="Send emails"
        loading={busy}
        onConfirm={runAction}
      />
      <ConfirmDialog
        open={action === "stop"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Stop sending?"
        description="Emails already sent stay sent. The rest won't go out."
        confirmLabel="Stop campaign"
        loading={busy}
        onConfirm={runAction}
      />
      <ConfirmDialog
        open={action === "delete"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Delete campaign?"
        description={`“${campaign.name}” and all its tracking and reply history will be permanently removed.`}
        confirmLabel="Delete campaign"
        destructive
        loading={busy}
        onConfirm={runAction}
      />
    </div>
  );
}
