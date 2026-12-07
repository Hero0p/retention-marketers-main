import { api } from "./axios";
import type { CampaignPerformance, DashboardFunnel, DashboardOverview, RecentReply } from "../lib/types";

export const dashboardApi = {
  getOverview: async (): Promise<DashboardOverview> => {
    const response = await api.get("/dashboard/overview");
    return response.data;
  },

  getFunnel: async (): Promise<DashboardFunnel> => {
    const response = await api.get("/dashboard/funnel");
    return response.data;
  },

  getRecentReplies: async (limit = 20): Promise<RecentReply[]> => {
    const response = await api.get("/dashboard/recent-replies", { params: { limit } });
    return response.data;
  },

  getCampaignPerformance: async (limit = 8): Promise<CampaignPerformance[]> => {
    const response = await api.get("/dashboard/campaign-performance", { params: { limit } });
    return response.data;
  },
};
