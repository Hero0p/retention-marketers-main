import { Link } from "react-router-dom";
import { Users, Send, CheckCheck, Eye, MessagesSquare, TicketPercent, IndianRupee, CircleAlert, Clock } from "lucide-react";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import FunnelList from "../components/charts/FunnelList";
import DeliveryBreakdown from "../components/charts/DeliveryBreakdown";
import EngagementTimeline from "../components/charts/EngagementTimeline";
import ColumnChart from "../components/charts/ColumnChart";
import WhatsAppPreview from "../components/WhatsAppPreview";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeading } from "../components/ui/card";
import { Badge, CampaignStatusBadge } from "../components/ui/badge";
import { Alert, Avatar } from "../components/ui/feedback";
import { useAuthStore } from "../store/authStore";
import { formatNumber, formatPercent } from "../lib/format";
import {
  DEMO_CAMPAIGN as C,
  DEMO_FAILURES,
  DEMO_REPLIES,
  DEMO_REPLY_TOPICS,
  DEMO_TIME_TO_READ,
  DEMO_TIMELINE,
  DEMO_TOTALS as T,
} from "../lib/demoData";

/** Ranked horizontal bars in one hue, figures printed beside each bar. */
function RankedBars({ rows, total }: { rows: { label: string; value: number }[]; total: number }) {
  const max = Math.max(...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${formatNumber(r.value)}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-muted-foreground">{r.label}</span>
            <span className="flex shrink-0 items-baseline gap-2">
              <span className="tabular font-medium">{formatNumber(r.value)}</span>
              <span className="w-11 text-right tabular text-xs text-muted-foreground">{formatPercent(r.value, total)}</span>
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded bg-muted">
            <div className="h-full rounded bg-primary/80" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function DemoAnalytics() {
  const signedIn = useAuthStore((s) => s.isAuthenticated);
  const cost = T.delivered * C.pricePerDelivered;
  const notCharged = T.audience - T.delivered;
  const coupons = DEMO_REPLY_TOPICS[0].count;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Badge tone="warning" className="mb-1">
            Sample report · mock data
          </Badge>
        }
        title={
          <span className="flex items-center gap-3">
            <span className="truncate">{C.name}</span>
            <CampaignStatusBadge status="Completed" />
          </span>
        }
        description={`Sent ${C.sentAt} to ${formatNumber(T.audience)} contacts · all messages sent in ${C.sendMinutes} minutes`}
        actions={
          <Button variant="outline" asChild>
            <Link to={signedIn ? "/campaigns" : "/login"}>{signedIn ? "Your campaigns" : "Sign in"}</Link>
          </Button>
        }
      />

      <Alert tone="info" title="This is an example, not your data">
        It shows what the analytics look like after a successful campaign to {formatNumber(T.audience)} customers. Every number, name and message on
        this page is made up, and nothing is sent or loaded from your account.
      </Alert>

      {/* Headline */}
      <Card className="overflow-hidden">
        <div className="grid gap-6 p-5 md:grid-cols-[1.3fr_1fr] md:items-center">
          <div>
            <p className="text-sm font-medium text-muted-foreground">Result</p>
            <p className="mt-1 text-2xl font-semibold leading-snug tracking-tight sm:text-3xl">
              {formatPercent(T.read, T.delivered, 0)} of delivered messages were read, and {formatNumber(T.redeemed)} customers redeemed the
              coupon.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 border-t pt-5 md:border-l md:border-t-0 md:pl-6 md:pt-0">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <IndianRupee className="h-3.5 w-3.5" /> Campaign cost
              </p>
              <p className="mt-1 text-2xl font-semibold">₹{formatNumber(cost)}</p>
              <p className="text-xs text-muted-foreground">
                ₹{C.pricePerDelivered} × {formatNumber(T.delivered)} delivered
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Not charged</p>
              <p className="mt-1 text-2xl font-semibold">{formatNumber(notCharged)}</p>
              <p className="text-xs text-muted-foreground">failed or never delivered</p>
            </div>
          </div>
        </div>
      </Card>

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Audience" icon={Users} value={formatNumber(T.audience)} hint="opted-in contacts" />
        <StatCard label="Sent" icon={Send} value={formatNumber(T.sent)} hint={`${formatPercent(T.sent, T.audience)} accepted by Meta`} />
        <StatCard label="Delivered" icon={CheckCheck} value={formatNumber(T.delivered)} hint={`${formatPercent(T.delivered, T.sent)} of sent`} />
        <StatCard label="Read" icon={Eye} value={formatNumber(T.read)} hint={`${formatPercent(T.read, T.delivered)} of delivered`} />
        <StatCard label="Replies" icon={MessagesSquare} value={formatNumber(T.replies)} hint={`${formatPercent(T.replies, T.delivered)} reply rate`} />
        <StatCard label="Coupons redeemed" icon={TicketPercent} value={formatNumber(T.redeemed)} hint={`${formatPercent(T.redeemed, T.delivered)} of delivered`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeading title="Engagement over 48 hours" description="Cumulative people reached, from the moment sending started" />
          <CardContent>
            <EngagementTimeline data={DEMO_TIMELINE} />
          </CardContent>
        </Card>
        <Card>
          <CardHeading title="Campaign funnel" description="Unique contacts at each stage" />
          <CardContent>
            <FunnelList
              stages={[
                { label: "Audience", value: T.audience },
                { label: "Delivered", value: T.delivered },
                { label: "Read", value: T.read },
                { label: "Replied", value: T.replies },
                { label: "Redeemed", value: T.redeemed },
              ]}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeading title="Where every message ended up" description={`All ${formatNumber(T.audience)} recipients`} />
          <CardContent>
            <DeliveryBreakdown counts={{ sent: T.sent, delivered: T.delivered, read: T.read, failed: T.failed, total: T.audience }} />
          </CardContent>
        </Card>
        <Card>
          <CardHeading
            title="How quickly people read it"
            description={`Time from delivery to read · ${formatPercent(DEMO_TIME_TO_READ[0].count + DEMO_TIME_TO_READ[1].count, T.read, 0)} within 30 minutes`}
            actions={<Clock className="h-4 w-4 text-muted-foreground" />}
          />
          <CardContent>
            <ColumnChart data={DEMO_TIME_TO_READ.map((r) => ({ label: r.bucket, short: r.short, value: r.count }))} unit="reads" total={T.read} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeading title="What customers replied about" description={`${formatNumber(T.replies)} replies, grouped by topic`} />
          <CardContent>
            <RankedBars rows={DEMO_REPLY_TOPICS.map((r) => ({ label: r.topic, value: r.count }))} total={T.replies} />
            <p className="mt-4 text-xs text-muted-foreground">
              {formatNumber(coupons)} people asked for the coupon and {formatNumber(T.redeemed)} used it in store ({formatPercent(T.redeemed, coupons, 0)}).
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeading title="Why some messages failed" description={`${formatNumber(T.failed)} of ${formatNumber(T.audience)} (${formatPercent(T.failed, T.audience)}) · none were charged`} />
          <CardContent>
            <ul className="divide-y">
              {DEMO_FAILURES.map((f) => (
                <li key={f.reason} className="flex items-center gap-3 py-3 first:pt-0">
                  <CircleAlert className="h-4 w-4 shrink-0 text-destructive" />
                  <span className="flex-1 text-sm">{f.reason}</span>
                  <span className="tabular text-sm font-medium">{formatNumber(f.count)}</span>
                  <span className="w-11 text-right tabular text-xs text-muted-foreground">{formatPercent(f.count, T.failed, 0)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              A further {formatNumber(T.sent - T.delivered)} messages were accepted by Meta but never reached the phone, usually because it was off for
              the whole period.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeading title="First replies" description="Names and numbers are fictional" />
          <CardContent>
            <ul className="divide-y">
              {DEMO_REPLIES.map((r) => (
                <li key={r.name} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                  <Avatar name={r.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <p className="text-sm font-medium">
                        {r.name} <span className="font-mono text-xs font-normal text-muted-foreground">{r.phone}</span>
                      </p>
                      <span className="text-xs text-muted-foreground">{r.ago}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{r.message}</p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeading title="Message sent" description={`${C.template} · ${C.language}`} />
          <CardContent>
            <WhatsAppPreview body={C.body} sampleName="Ananya" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
