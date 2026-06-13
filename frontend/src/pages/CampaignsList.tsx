import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Plus, Play, Square, Trash2, Megaphone } from "lucide-react";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { campaignsApi } from "../api/campaigns";
import { templatesApi } from "../api/templates";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardFooter, CardDescription } from "../components/ui/card";

const campaignSchema = z.object({
  campaign_name: z.string().min(2, "Name is required"),
  template_id: z.string().uuid("Please select a template"),
});

type CampaignForm = z.infer<typeof campaignSchema>;

export default function CampaignsList() {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { register, handleSubmit, reset, formState: { errors } } = useForm<CampaignForm>({
    resolver: zodResolver(campaignSchema),
  });

  const fetchData = async () => {
    try {
      setIsLoading(true);
      const [campsData, tempsData] = await Promise.all([
        campaignsApi.getCampaigns(),
        templatesApi.getTemplates()
      ]);
      setCampaigns(campsData);
      setTemplates(tempsData);
    } catch (error) {
      toast.error("Failed to fetch campaigns data");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const onSubmit = async (data: CampaignForm) => {
    try {
      setIsSubmitting(true);
      await campaignsApi.createCampaign(data);
      toast.success("Campaign created");
      setIsModalOpen(false);
      reset();
      fetchData();
    } catch (error) {
      toast.error("Failed to create campaign");
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'draft': return 'bg-gray-100 text-gray-800';
      case 'running': return 'bg-blue-100 text-blue-800';
      case 'completed': return 'bg-green-100 text-green-800';
      case 'stopped': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Campaigns</h2>
          <p className="text-muted-foreground">Create and manage your WhatsApp broadcasts</p>
        </div>
        <Button onClick={() => setIsModalOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Create Campaign
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center h-64">Loading campaigns...</div>
      ) : campaigns.length === 0 ? (
        <Card className="flex flex-col items-center justify-center h-64 text-center p-6">
          <Megaphone className="h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold">No campaigns yet</h3>
          <p className="text-muted-foreground mb-4 max-w-sm">
            Create your first campaign to broadcast messages to your contacts.
          </p>
          <Button onClick={() => setIsModalOpen(true)}>Create Campaign</Button>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {campaigns.map((campaign) => (
            <Card key={campaign.id} className="flex flex-col hover:border-primary/50 transition-colors">
              <Link to={`/campaigns/${campaign.id}`} className="flex-1 flex flex-col">
                <CardHeader>
                  <div className="flex justify-between items-start">
                    <CardTitle className="text-xl">{campaign.campaign_name}</CardTitle>
                    <span className={`text-xs px-2 py-1 rounded-full font-medium ${getStatusColor(campaign.status)}`}>
                      {campaign.status.toUpperCase()}
                    </span>
                  </div>
                  <CardDescription>
                    Created: {new Date(campaign.created_at).toLocaleDateString()}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex-1">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Template:</span>
                    <span className="font-medium truncate max-w-[150px]">
                      {templates.find(t => t.id === campaign.template_id)?.template_name || "Unknown"}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm mt-2">
                    <span className="text-muted-foreground">Total Contacts:</span>
                    <span className="font-medium">{campaign.total_contacts}</span>
                  </div>
                </CardContent>
              </Link>
            </Card>
          ))}
        </div>
      )}

      {/* Create Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <Card className="relative z-50 w-full max-w-md rounded-2xl bg-[#222425] p-6 shadow-2xl border border-gray-700 mx-4">
            <CardHeader className="px-0 pt-0">
              <CardTitle>Create New Campaign</CardTitle>
              <CardDescription>
                Set up a new broadcast. You can review it before sending.
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleSubmit(onSubmit)}>
              <CardContent className="space-y-4 px-0">
                <div className="space-y-2">
                  <Label htmlFor="campaign_name">Campaign Name</Label>
                  <Input id="campaign_name" placeholder="Summer Sale Broadcast" className="bg-[#161616] border-gray-700" {...register("campaign_name")} />
                  {errors.campaign_name && <p className="text-xs text-destructive">{errors.campaign_name.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="template_id">Message Template</Label>
                  <select 
                    id="template_id"
                    className="flex h-10 w-full rounded-md border border-gray-700 bg-[#161616] px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    {...register("template_id")}
                  >
                    <option value="">Select a template...</option>
                    {templates.map(t => (
                      <option key={t.id} value={t.id}>{t.template_name}</option>
                    ))}
                  </select>
                  {errors.template_id && <p className="text-xs text-destructive">{errors.template_id.message}</p>}
                </div>
              </CardContent>
              <CardFooter className="flex justify-end gap-2 border-t border-gray-700 pt-4 px-0 pb-0">
                <Button variant="outline" type="button" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Creating..." : "Create Campaign"}
                </Button>
              </CardFooter>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
