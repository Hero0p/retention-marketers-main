import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Play, Square, Trash2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { campaignsApi } from "../api/campaigns";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from "recharts";

export default function CampaignDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [campaign, setCampaign] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchData = async () => {
    if (!id) return;
    try {
      const [campData, statsData, msgsData] = await Promise.all([
        campaignsApi.getCampaign(id),
        campaignsApi.getStats(id),
        campaignsApi.getMessages(id)
      ]);
      setCampaign(campData);
      setStats(statsData);
      setMessages(msgsData.messages || []);
    } catch (error) {
      toast.error("Failed to load campaign details");
      navigate("/campaigns");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // Poll for updates if campaign is running
    const interval = setInterval(() => {
      if (campaign?.status === 'running') fetchData();
    }, 5000);
    return () => clearInterval(interval);
  }, [id, campaign?.status]);

  const handleStart = async () => {
    try {
      await campaignsApi.startCampaign(id!);
      toast.success("Campaign started");
      fetchData();
    } catch (error) {
      toast.error("Failed to start campaign");
    }
  };

  const handleStop = async () => {
    try {
      await campaignsApi.stopCampaign(id!);
      toast.success("Campaign stopped");
      fetchData();
    } catch (error) {
      toast.error("Failed to stop campaign");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Are you sure you want to delete this campaign?")) return;
    try {
      await campaignsApi.deleteCampaign(id!);
      toast.success("Campaign deleted");
      navigate("/campaigns");
    } catch (error) {
      toast.error("Failed to delete campaign");
    }
  };

  if (isLoading && !campaign) return <div>Loading...</div>;
  if (!campaign) return <div>Campaign not found</div>;

  const chartData = stats ? [
    { name: "Sent", value: stats.sent, fill: "#8884d8" },
    { name: "Delivered", value: stats.delivered, fill: "#82ca9d" },
    { name: "Read", value: stats.read, fill: "#ffc658" },
    { name: "Failed", value: stats.failed, fill: "#ef4444" },
  ] : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate("/campaigns")}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1">
          <h2 className="text-3xl font-bold tracking-tight">{campaign.campaign_name}</h2>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-sm font-medium px-2 py-0.5 rounded-full bg-secondary/10 text-secondary">
              {campaign.status.toUpperCase()}
            </span>
            <span className="text-sm text-muted-foreground">
              Total Contacts: {campaign.total_contacts}
            </span>
          </div>
        </div>
        
        <div className="flex gap-2">
          {campaign.status.toLowerCase() === 'draft' && (
            <Button onClick={handleStart} className="bg-primary hover:bg-primary/90 text-primary-foreground">
              <Play className="mr-2 h-4 w-4" /> Start Campaign
            </Button>
          )}
          {campaign.status.toLowerCase() === 'running' && (
            <Button onClick={handleStop} variant="destructive">
              <Square className="mr-2 h-4 w-4" /> Stop Campaign
            </Button>
          )}
          <Button variant="outline" className="text-destructive hover:bg-destructive/10" onClick={handleDelete}>
            <Trash2 className="mr-2 h-4 w-4" /> Delete
          </Button>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Delivery Stats</CardTitle>
            <CardDescription>Real-time message delivery tracking</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" />
                <YAxis dataKey="name" type="category" />
                <Tooltip />
                <Bar dataKey="value" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Messages</CardTitle>
            <CardDescription>Latest updates from contacts</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px] overflow-auto">
            <div className="space-y-4">
              {messages.length === 0 ? (
                <div className="text-center text-muted-foreground py-8">No messages sent yet</div>
              ) : (
                messages.slice(0, 50).map(msg => (
                  <div key={msg.id} className="flex justify-between items-center border-b pb-2 last:border-0">
                    <div>
                      <div className="font-medium text-sm">{msg.contact_phone_number}</div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(msg.created_at).toLocaleString()}
                      </div>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full ${
                      msg.status.toLowerCase() === 'read' ? 'bg-green-100 text-green-800' :
                      msg.status.toLowerCase() === 'delivered' ? 'bg-blue-100 text-blue-800' :
                      msg.status.toLowerCase() === 'failed' ? 'bg-red-100 text-red-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>
                      {msg.status.toUpperCase()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
