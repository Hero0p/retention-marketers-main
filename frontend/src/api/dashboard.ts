import { api } from "./axios";

export const dashboardApi = {
  getOverview: async () => {
    const response = await api.get("/dashboard/overview");
    return response.data;
  },
  
  getFunnel: async () => {
    const response = await api.get("/dashboard/funnel");
    return response.data;
  },
  
  getRecentReplies: async () => {
    const response = await api.get("/dashboard/recent-replies");
    return response.data;
  }
};
