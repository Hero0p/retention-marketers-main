import { api } from "./axios";
import type { Campaign, CampaignMessage, CampaignStats } from "../lib/types";

export interface CampaignMessageList {
  messages: CampaignMessage[];
  total: number;
  page: number;
  limit: number;
}

export const campaignsApi = {
  getCampaigns: async (): Promise<Campaign[]> => {
    const response = await api.get("/campaigns");
    return response.data;
  },

  getCampaign: async (id: string): Promise<Campaign> => {
    const response = await api.get(`/campaigns/${id}`);
    return response.data;
  },

  createCampaign: async (data: { campaign_name: string; template_id: string }): Promise<Campaign> => {
    const response = await api.post("/campaigns", data);
    return response.data;
  },

  startCampaign: async (id: string): Promise<{ message: string }> => {
    const response = await api.post(`/campaigns/${id}/start`);
    return response.data;
  },

  stopCampaign: async (id: string): Promise<Campaign> => {
    const response = await api.post(`/campaigns/${id}/stop`);
    return response.data;
  },

  deleteCampaign: async (id: string) => {
    await api.delete(`/campaigns/${id}`);
  },

  getStats: async (id: string): Promise<CampaignStats> => {
    const response = await api.get(`/campaigns/${id}/stats`);
    return response.data;
  },

  getMessages: async (id: string, page = 1, limit = 25): Promise<CampaignMessageList> => {
    const response = await api.get(`/campaigns/${id}/messages`, { params: { page, limit } });
    return response.data;
  },
};
