import { api } from "./axios";

export const repliesApi = {
  getReplies: async (skip = 0, limit = 100) => {
    const response = await api.get("/dashboard/recent-replies", {
      params: { skip, limit }
    });
    return response.data;
  }
};
