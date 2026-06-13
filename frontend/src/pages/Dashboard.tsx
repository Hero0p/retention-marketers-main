import { useEffect, useState } from "react";
import { 
  Users, 
  Send, 
  CheckCircle2, 
  CheckCheck, 
  Reply, 
  BarChart3 
} from "lucide-react";
import { toast } from "sonner";
import { dashboardApi } from "../api/dashboard";
import { useDashboardStore } from "../store/dashboardStore";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle 
} from "../components/ui/card";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  LineChart,
  Line,
  FunnelChart,
  Funnel,
  LabelList
} from "recharts";

function KPICard({ title, value, icon: Icon }: { title: string; value: string | number; icon: any }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const [isLoading, setIsLoading] = useState(true);
  const { 
    overview, 
    funnel, 
    recentReplies, 
    setOverview, 
    setFunnel, 
    setRecentReplies 
  } = useDashboardStore();

  useEffect(() => {
    async function loadData() {
      try {
        setIsLoading(true);
        const [overviewData, funnelData, repliesData] = await Promise.all([
          dashboardApi.getOverview(),
          dashboardApi.getFunnel(),
          dashboardApi.getRecentReplies()
        ]);
        
        setOverview(overviewData);
        setFunnel(funnelData);
        setRecentReplies(repliesData);
      } catch (error) {
        toast.error("Failed to load dashboard data");
      } finally {
        setIsLoading(false);
      }
    }
    
    loadData();
  }, [setOverview, setFunnel, setRecentReplies]);

  if (isLoading && !overview) {
    return <div className="flex items-center justify-center h-64">Loading dashboard...</div>;
  }

  // Format funnel data for Recharts
  const funnelChartData = funnel ? [
    { name: "Contacts", value: funnel.contacts, fill: "#8884d8" },
    { name: "Sent", value: funnel.sent, fill: "#83a6ed" },
    { name: "Delivered", value: funnel.delivered, fill: "#8dd1e1" },
    { name: "Read", value: funnel.read, fill: "#82ca9d" },
    { name: "Replies", value: funnel.replied, fill: "#a4de6c" },
  ] : [];

  // Dummy data for Campaign Comparison (until API provides it)
  const campaignData = [
    { name: "Promo A", sent: 4000, delivered: 3800, read: 2400 },
    { name: "Alert B", sent: 3000, delivered: 2900, read: 1398 },
    { name: "Newsletter", sent: 2000, delivered: 1800, read: 9800 },
    { name: "Update C", sent: 2780, delivered: 2700, read: 1908 },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Dashboard</h2>
        <p className="text-muted-foreground">Welcome to RetentionMarketers Analytics</p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <KPICard title="Total Contacts" value={overview?.contacts || 0} icon={Users} />
        <KPICard title="Total Campaigns" value={overview?.campaigns || 0} icon={BarChart3} />
        <KPICard title="Messages Sent" value={overview?.messages_sent || 0} icon={Send} />
        <KPICard title="Messages Delivered" value={overview?.delivered || 0} icon={CheckCircle2} />
        <KPICard title="Messages Read" value={overview?.read || 0} icon={CheckCheck} />
        <KPICard title="Total Replies" value={overview?.replies || 0} icon={Reply} />
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        {/* Funnel Chart */}
        <Card className="col-span-4">
          <CardHeader>
            <CardTitle>Delivery Funnel</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <FunnelChart>
                <Tooltip />
                <Funnel
                  dataKey="value"
                  data={funnelChartData}
                  isAnimationActive
                >
                  <LabelList position="right" fill="#000" stroke="none" dataKey="name" />
                </Funnel>
              </FunnelChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Recent Replies Widget */}
        <Card className="col-span-3">
          <CardHeader>
            <CardTitle>Recent Replies</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px] overflow-auto">
            <div className="space-y-4">
              {recentReplies && recentReplies.length > 0 ? (
                recentReplies.map((reply: any) => (
                  <div key={reply.id} className="flex flex-col space-y-1 pb-4 border-b last:border-0">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">{reply.contact_name || reply.contact_phone}</span>
                      <span className="text-xs text-muted-foreground">
                        {reply.created_at ? new Date(reply.created_at).toLocaleDateString() : "N/A"}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">{reply.message}</p>
                  </div>
                ))
              ) : (
                <div className="text-sm text-muted-foreground text-center py-8">
                  No replies yet
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Campaign Comparison */}
      <Card>
        <CardHeader>
          <CardTitle>Campaign Comparison</CardTitle>
        </CardHeader>
        <CardContent className="h-[350px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={campaignData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="sent" fill="#8884d8" name="Sent" />
              <Bar dataKey="delivered" fill="#82ca9d" name="Delivered" />
              <Bar dataKey="read" fill="#ffc658" name="Read" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
