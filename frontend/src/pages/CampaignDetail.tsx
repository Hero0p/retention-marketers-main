import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Play, Square, Trash2, ArrowLeft, Send, CheckCheck, Eye, CircleAlert, MessagesSquare, Inbox, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { campaignsApi } from "../api/campaigns";
import { templatesApi } from "../api/templates";
import { dashboardApi } from "../api/dashboard";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import DeliveryBreakdown from "../components/charts/DeliveryBreakdown";
import WhatsAppPreview from "../components/WhatsAppPreview";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeading } from "../components/ui/card";
import { CampaignStatusBadge, MessageStatusBadge } from "../components/ui/badge";
import { ConfirmDialog } from "../components/ui/dialog";
import { Alert, Avatar, EmptyState, Meter, Skeleton } from "../components/ui/feedback";
import { Table, THead, TBody, TR, TH, TD, Pagination } from "../components/ui/table";
import { getErrorMessage } from "../lib/errors";
import { formatDateTime, formatNumber, formatPercent, formatRelative, ratio } from "../lib/format";
import type { Campaign, CampaignMessage, CampaignStats, RecentReply, Template } from "../lib/types";
import { useAsyncData } from "../lib/useAsyncData";
import { fillVariables } from "../lib/templateVars";

const PAGE_SIZE = 25;
type Action = "start" | "stop" | "delete" | null;

export default function CampaignDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [template, setTemplate] = useState<Template | null>(null);
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<Action>(null);
  const [busy, setBusy] = useState(false);

  const loader = useCallback(async () => {
    const cid = id!;
    const [campaign, stats, msgs] = await Promise.all([
      campaignsApi.getCampaign(cid),
      campaignsApi.getStats(cid),
      campaignsApi.getMessages(cid, page, PAGE_SIZE),
    ]);
    let replies: RecentReply[] = [];
    if (stats.replies > 0) {
      replies = await dashboardApi
        .getRecentReplies(500)
        .then((all) => all.filter((r) => r.campaign_id === cid))
        .catch(() => []);
    }
    return { campaign, stats, messages: msgs.messages, msgTotal: msgs.total, replies };
  }, [id, page]);

  const { data, loading: isLoading, error, reload: fetchData, refreshSilently } = useAsyncData(loader);
  const campaign: Campaign | null = data?.campaign ?? null;
  const stats: CampaignStats | null = data?.stats ?? null;
  const messages = useMemo<CampaignMessage[]>(() => data?.messages ?? [], [data]);
  const msgTotal = data?.msgTotal ?? 0;
  const replies = data?.replies ?? [];

  useEffect(() => {
    if (!error) return;
    toast.error(getErrorMessage(error, "Failed to load campaign"));
    navigate("/campaigns");
  }, [error, navigate]);

  // Load template once we know it
  const templateId = campaign?.template_id;
  useEffect(() => {
    if (!templateId) return;
    let ignore = false;
    templatesApi.getTemplate(templateId).then(
      (t) => !ignore && setTemplate(t),
      () => !ignore && setTemplate(null)
    );
    return () => {
      ignore = true;
    };
  }, [templateId]);

  // Poll while sending (status values are capitalised: "Running").
  const running = campaign?.status === "Running";
  useEffect(() => {
    if (!running) return;
    const t = setInterval(refreshSilently, 3000);
    return () => clearInterval(t);
  }, [running, refreshSilently]);

  const topError = useMemo(() => {
    const counts = new Map<string, number>();
    messages.forEach((m) => m.status === "Failed" && m.error_reason && counts.set(m.error_reason, (counts.get(m.error_reason) ?? 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }, [messages]);

  const runAction = async () => {
    if (!id || !action) return;
    try {
      setBusy(true);
      if (action === "start") {
        const res = await campaignsApi.startCampaign(id);
        toast.success(res.message);
      } else if (action === "stop") {
        await campaignsApi.stopCampaign(id);
        toast.success("Campaign stopped");
      } else {
        await campaignsApi.deleteCampaign(id);
        toast.success("Campaign deleted");
        navigate("/campaigns");
        return;
      }
      setAction(null);
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setAction(null);
    } finally {
      setBusy(false);
    }
  };

  if (isLoading && !campaign) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }
  if (!campaign) return null;

  const s = stats ?? { sent: 0, delivered: 0, read: 0, failed: 0, processed: 0, replies: 0 };
  const isDraft = campaign.status === "Draft";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link to="/campaigns" className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> Campaigns
          </Link>
        }
        title={
          <span className="flex items-center gap-3">
            <span className="truncate">{campaign.campaign_name}</span>
            <CampaignStatusBadge status={campaign.status} />
          </span>
        }
        description={
          isDraft
            ? `Draft · created ${formatRelative(campaign.created_at)}`
            : `Started ${formatDateTime(campaign.sent_at)} · ${formatNumber(campaign.total_contacts)} recipients`
        }
        actions={
          <>
            <Button variant="outline" size="icon" onClick={fetchData} aria-label="Refresh">
              <RefreshCw />
            </Button>
            {isDraft && (
              <Button onClick={() => setAction("start")}>
                <Play /> Start campaign
              </Button>
            )}
            {running && (
              <Button variant="destructive" onClick={() => setAction("stop")}>
                <Square /> Stop
              </Button>
            )}
            <Button variant="outline" onClick={() => setAction("delete")} disabled={running}>
              <Trash2 /> Delete
            </Button>
          </>
        }
      />

      {running && (
        <Card className="p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-medium">Sending…</span>
            <span className="tabular text-muted-foreground">
              {formatNumber(s.processed)} of {formatNumber(campaign.total_contacts)}
            </span>
          </div>
          <Meter value={ratio(s.processed, campaign.total_contacts)} label="Send progress" />
        </Card>
      )}

      {campaign.status === "Failed" && topError && (
        <Alert tone="danger" title="Messages could not be sent">
          WhatsApp returned: <span className="font-mono text-xs">{topError}</span>
          <p className="mt-1">
            Check your credentials in{" "}
            <Link to="/settings" className="font-medium text-foreground underline underline-offset-2">
              Settings
            </Link>{" "}
            and that the template name and language match WhatsApp Manager.
          </p>
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard label="Sent" icon={Send} value={formatNumber(s.sent)} hint={`${formatPercent(s.sent, campaign.total_contacts)} of audience`} />
        <StatCard label="Delivered" icon={CheckCheck} value={formatNumber(s.delivered)} hint={`${formatPercent(s.delivered, s.sent)} of sent`} />
        <StatCard label="Read" icon={Eye} value={formatNumber(s.read)} hint={`${formatPercent(s.read, s.delivered)} of delivered`} />
        <StatCard label="Replies" icon={MessagesSquare} value={formatNumber(s.replies)} hint={`${formatPercent(s.replies, s.sent)} reply rate`} />
        <StatCard label="Failed" icon={CircleAlert} value={formatNumber(s.failed)} hint={`${formatPercent(s.failed, s.processed)} of attempts`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeading title="Delivery breakdown" description="Where every recipient's message currently stands" />
          <CardContent>
            {isDraft ? (
              <EmptyState className="py-8" icon={Send} title="Not sent yet" description="Start the campaign to send this template to all your contacts." />
            ) : (
              <DeliveryBreakdown
                counts={{ sent: s.sent, delivered: s.delivered, read: s.read, failed: s.failed, total: campaign.total_contacts }}
              />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeading
            title="Template"
            description={template ? `${template.meta_template_name} · ${template.language_code}` : "Template was deleted"}
          />
          <CardContent>
            {template ? (
              <WhatsAppPreview body={fillVariables(template.message_body, template.body_variables)} headerImageUrl={template.header_image_url} />
            ) : (
              <p className="text-sm text-muted-foreground">This campaign's template no longer exists.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeading title="Messages" description={`${formatNumber(msgTotal)} message${msgTotal === 1 ? "" : "s"}`} />
        {messages.length === 0 ? (
          <EmptyState className="py-10" icon={Inbox} title="No messages yet" description={isDraft ? "Messages will appear here once the campaign starts." : "Waiting for the first message…"} />
        ) : (
          <>
            <Table>
              <THead>
                <tr>
                  <TH>Recipient</TH>
                  <TH>Status</TH>
                  <TH className="hidden md:table-cell">Details</TH>
                  <TH className="text-right">Time</TH>
                </tr>
              </THead>
              <TBody>
                {messages.map((m) => (
                  <TR key={m.id}>
                    <TD>
                      <div className="flex items-center gap-3">
                        <Avatar name={m.contact_name || m.contact_phone_number} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{m.contact_name || "Unnamed"}</p>
                          <p className="font-mono text-xs text-muted-foreground">{m.contact_phone_number}</p>
                        </div>
                      </div>
                    </TD>
                    <TD>
                      <MessageStatusBadge status={m.status} />
                      {m.error_reason && <p className="mt-1 max-w-xs text-xs text-destructive md:hidden">{m.error_reason}</p>}
                    </TD>
                    <TD className="hidden max-w-md md:table-cell">
                      {m.error_reason ? (
                        <p className="line-clamp-2 text-xs text-destructive" title={m.error_reason}>
                          {m.error_reason}
                        </p>
                      ) : (
                        <p className="truncate font-mono text-[11px] text-muted-foreground" title={m.whatsapp_message_id ?? undefined}>
                          {m.whatsapp_message_id ?? "—"}
                        </p>
                      )}
                    </TD>
                    <TD className="whitespace-nowrap text-right text-xs text-muted-foreground">{formatDateTime(m.created_at)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            {msgTotal > PAGE_SIZE && <Pagination page={page} limit={PAGE_SIZE} total={msgTotal} onPageChange={setPage} />}
          </>
        )}
      </Card>

      {replies.length > 0 && (
        <Card>
          <CardHeading title="Replies" description="Customers who responded to this campaign" />
          <CardContent>
            <ul className="divide-y">
              {replies.map((r) => (
                <li key={r.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                  <Avatar name={r.contact_name || r.contact_phone} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-medium">{r.contact_name || r.contact_phone}</p>
                      <span className="text-xs text-muted-foreground">{formatRelative(r.created_at)}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{r.message}</p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={action === "start"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Start sending?"
        description="This template will be sent to all of your contacts via WhatsApp. This can't be undone."
        confirmLabel="Start campaign"
        loading={busy}
        onConfirm={runAction}
      />
      <ConfirmDialog
        open={action === "stop"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Stop this campaign?"
        description="Messages already sent stay delivered. Remaining contacts will not receive the message."
        confirmLabel="Stop campaign"
        destructive
        loading={busy}
        onConfirm={runAction}
      />
      <ConfirmDialog
        open={action === "delete"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Delete campaign?"
        description="The campaign and all of its message and reply history will be permanently removed."
        confirmLabel="Delete campaign"
        destructive
        loading={busy}
        onConfirm={runAction}
      />
    </div>
  );
}
