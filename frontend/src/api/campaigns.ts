import { api } from "./axios";

export const campaignsApi = {
  getCampaigns: async (skip = 0, limit = 100) => {
    const response = await api.get("/campaigns", {
      params: { skip, limit }
    });
    return response.data;
  },
  
  getCampaign: async (id: string) => {
    const response = await api.get(`/campaigns/${id}`);
    return response.data;
  },
  
  createCampaign: async (data: any) => {
    const response = await api.post("/campaigns", data);
    return response.data;
  },
  
  startCampaign: async (id: string) => {
    const response = await api.post(`/campaigns/${id}/start`);
    return response.data;
  },
  
  stopCampaign: async (id: string) => {
    const response = await api.post(`/campaigns/${id}/stop`);
    return response.data;
  },
  
  deleteCampaign: async (id: string) => {
    const response = await api.delete(`/campaigns/${id}`);
    return response.data;
  },
  
  getStats: async (id: string) => {
    const response = await api.get(`/campaigns/${id}/stats`);
    return response.data;
  },
  
  getMessages: async (id: string, skip = 0, limit = 100) => {
    const response = await api.get(`/campaigns/${id}/messages`, {
      params: { skip, limit }
    });
    return response.data;
  }
};
