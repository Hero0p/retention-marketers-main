import { useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Users,
  Send,
  CheckCheck,
  Eye,
  MessagesSquare,
  CircleAlert,
  Plus,
  ArrowRight,
  RefreshCw,
  CircleCheck,
  Circle,
  BarChart3,
} from "lucide-react";
import { toast } from "sonner";
import { dashboardApi } from "../api/dashboard";
import { templatesApi } from "../api/templates";
import { useWhatsAppStore } from "../store/whatsappStore";
import { useAuthStore } from "../store/authStore";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import FunnelList from "../components/charts/FunnelList";
import CampaignPerformanceChart from "../components/charts/CampaignPerformanceChart";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeading } from "../components/ui/card";
import { CampaignStatusBadge } from "../components/ui/badge";
import { EmptyState, Skeleton, Avatar } from "../components/ui/feedback";
import { Table, THead, TBody, TR, TH, TD } from "../components/ui/table";
import { formatCompact, formatNumber, formatPercent, formatRelative } from "../lib/format";
import type { CampaignPerformance, DashboardFunnel, DashboardOverview, RecentReply } from "../lib/types";
import { useAsyncData } from "../lib/useAsyncData";
import { cn } from "@/lib/utils";

interface DashboardData {
  overview: DashboardOverview | null;
  funnel: DashboardFunnel | null;
  replies: RecentReply[];
  performance: CampaignPerformance[];
  templateCount: number;
}

const EMPTY: DashboardData = { overview: null, funnel: null, replies: [], performance: [], templateCount: 0 };

function SetupChecklist({ steps }: { steps: { done: boolean; label: string; text: string; to: string }[] }) {
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  return (
    <Card>
      <CardHeading
        title="Get started"
        description={`${done} of ${steps.length} steps complete – finish setup to launch your first campaign.`}
      />
      <CardContent>
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.label}>
              <Link
                to={s.to}
                className={cn(
                  "flex h-full gap-3 rounded-lg border p-3 transition-colors hover:border-primary/40 hover:bg-muted/40",
                  s.done && "opacity-70"
                )}
              >
                {s.done ? (
                  <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                )}
                <span className="min-w-0">
                  <span className={cn("block text-sm font-medium", s.done && "line-through decoration-muted-foreground/50")}>
                    {i + 1}. {s.label}
                  </span>
                  <span className="block text-xs text-muted-foreground">{s.text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const waStatus = useWhatsAppStore((s) => s.status);
  const loader = useCallback(async (): Promise<DashboardData> => {
    const [overview, funnel, replies, performance, templates] = await Promise.allSettled([
      dashboardApi.getOverview(),
      dashboardApi.getFunnel(),
      dashboardApi.getRecentReplies(6),
      dashboardApi.getCampaignPerformance(8),
      templatesApi.getTemplates(),
    ]);
    if ([overview, funnel, replies, performance].some((r) => r.status === "rejected")) {
      toast.error("Some dashboard data could not be loaded");
    }
    return {
      overview: overview.status === "fulfilled" ? overview.value : null,
      funnel: funnel.status === "fulfilled" ? funnel.value : null,
      replies: replies.status === "fulfilled" ? replies.value : [],
      performance: performance.status === "fulfilled" ? performance.value : [],
      templateCount: templates.status === "fulfilled" ? templates.value.length : 0,
    };
  }, []);

  const { data: loaded, loading: isLoading, reload: load } = useAsyncData(loader);
  const data = loaded ?? EMPTY;

  const o = data.overview;
  const sentTotal = o?.messages_sent ?? 0;
  const attempted = sentTotal + (o?.failed ?? 0);
  const launched = data.performance.some((p) => p.status !== "Draft");

  const steps = [
    { done: !!waStatus?.connected, label: "Connect WhatsApp", text: "Add your Cloud API credentials.", to: "/settings" },
    { done: (o?.contacts ?? 0) > 0, label: "Import contacts", text: "Upload a CSV of your customers.", to: "/contacts" },
    { done: data.templateCount > 0, label: "Add a template", text: "Register an approved Meta template.", to: "/templates" },
    { done: launched, label: "Launch a campaign", text: "Send your first broadcast.", to: "/campaigns" },
  ];

  const hasActivity = data.performance.some((p) => p.sent + p.failed > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back${user?.company_name ? `, ${user.company_name}` : ""}`}
        description="Here's how your WhatsApp campaigns are performing."
        actions={
          <>
            <Button variant="outline" size="icon" onClick={load} disabled={isLoading} aria-label="Refresh">
              <RefreshCw className={isLoading ? "animate-spin" : undefined} />
            </Button>
            <Button onClick={() => navigate("/campaigns?new=1")}>
              <Plus /> New campaign
            </Button>
          </>
        }
      />

      {!isLoading && <SetupChecklist steps={steps} />}

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard loading={isLoading} label="Contacts" icon={Users} value={formatCompact(o?.contacts)} hint={`${formatNumber(o?.campaigns)} campaigns`} />
        <StatCard loading={isLoading} label="Messages sent" icon={Send} value={formatCompact(sentTotal)} hint={attempted ? `${formatPercent(sentTotal, attempted)} accepted` : "No sends yet"} />
        <StatCard loading={isLoading} label="Delivered" icon={CheckCheck} value={formatCompact(o?.delivered)} hint={`${formatPercent(o?.delivered ?? 0, sentTotal)} delivery rate`} />
        <StatCard loading={isLoading} label="Read" icon={Eye} value={formatCompact(o?.read)} hint={`${formatPercent(o?.read ?? 0, o?.delivered ?? 0)} of delivered`} />
        <StatCard loading={isLoading} label="Replies" icon={MessagesSquare} value={formatCompact(o?.replies)} hint={`${formatPercent(o?.replies ?? 0, sentTotal)} reply rate`} />
        <StatCard loading={isLoading} label="Failed" icon={CircleAlert} value={formatCompact(o?.failed)} hint={`${formatPercent(o?.failed ?? 0, attempted)} of attempts`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Campaign performance */}
        <Card className="lg:col-span-2">
          <CardHeading
            title="Campaign performance"
            description="Outcome of every message, by campaign (most recent 8)"
            actions={
              <Button variant="ghost" size="sm" asChild>
                <Link to="/campaigns">
                  View all <ArrowRight />
                </Link>
              </Button>
            }
          />
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-56 w-full" />
            ) : hasActivity ? (
              <CampaignPerformanceChart data={data.performance.filter((p) => p.sent + p.failed > 0)} />
            ) : (
              <EmptyState
                icon={BarChart3}
                title="No campaign activity yet"
                description="Once you launch a campaign, delivery and read rates will appear here."
                action={
                  <Button size="sm" onClick={() => navigate("/campaigns?new=1")}>
                    <Plus /> Create campaign
                  </Button>
                }
              />
            )}
          </CardContent>
        </Card>

        {/* Funnel */}
        <Card>
          <CardHeading title="Engagement funnel" description="Unique contacts reached at each stage, all campaigns" />
          <CardContent>
            {isLoading || !data.funnel ? (
              <div className="space-y-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            ) : (
              <FunnelList
                stages={[
                  { label: "Contacts", value: data.funnel.contacts },
                  { label: "Sent", value: data.funnel.sent },
                  { label: "Delivered", value: data.funnel.delivered },
                  { label: "Read", value: data.funnel.read },
                  { label: "Replied", value: data.funnel.replied },
                ]}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent campaigns */}
        <Card className="overflow-hidden lg:col-span-2">
          <CardHeading title="Recent campaigns" />
          {isLoading ? (
            <div className="space-y-2 p-5 pt-0">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : data.performance.length === 0 ? (
            <EmptyState icon={Send} title="No campaigns yet" description="Create a campaign to broadcast a template to your contacts." />
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Campaign</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Audience</TH>
                  <TH className="text-right">Delivered</TH>
                  <TH className="text-right">Read</TH>
                  <TH className="text-right">Replies</TH>
                </tr>
              </THead>
              <TBody>
                {data.performance.slice(0, 6).map((p) => (
                  <TR key={p.id} className="cursor-pointer" onClick={() => navigate(`/campaigns/${p.id}`)}>
                    <TD>
                      <p className="max-w-[220px] truncate font-medium">{p.campaign_name}</p>
                      <p className="text-xs text-muted-foreground">{formatRelative(p.created_at)}</p>
                    </TD>
                    <TD>
                      <CampaignStatusBadge status={p.status} />
                    </TD>
                    <TD className="text-right tabular">{formatNumber(p.total_contacts)}</TD>
                    <TD className="text-right tabular">{formatPercent(p.delivered, p.sent)}</TD>
                    <TD className="text-right tabular">{formatPercent(p.read, p.sent)}</TD>
                    <TD className="text-right tabular">{formatNumber(p.replies)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>

        {/* Recent replies */}
        <Card className="flex flex-col">
          <CardHeading
            title="Latest replies"
            actions={
              <Button variant="ghost" size="sm" asChild>
                <Link to="/replies">
                  Inbox <ArrowRight />
                </Link>
              </Button>
            }
          />
          <CardContent className="flex-1">
            {isLoading ? (
              <div className="space-y-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : data.replies.length === 0 ? (
              <EmptyState
                className="py-8"
                icon={MessagesSquare}
                title="No replies yet"
                description="Customer responses to your campaigns will show up here."
              />
            ) : (
              <ul className="-mx-2 space-y-1">
                {data.replies.map((r) => (
                  <li key={r.id} className="flex gap-3 rounded-lg p-2 hover:bg-muted/40">
                    <Avatar name={r.contact_name || r.contact_phone} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-medium">{r.contact_name || r.contact_phone}</p>
                        <span className="shrink-0 text-[11px] text-muted-foreground">{formatRelative(r.created_at)}</span>
                      </div>
                      <p className="truncate text-sm text-muted-foreground">{r.message}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
