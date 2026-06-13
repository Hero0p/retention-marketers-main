import { api } from "./axios";

export const templatesApi = {
  getTemplates: async (skip = 0, limit = 100) => {
    const response = await api.get("/templates", {
      params: { skip, limit }
    });
    return response.data;
  },
  
  getTemplate: async (id: string) => {
    const response = await api.get(`/templates/${id}`);
    return response.data;
  },
  
  createTemplate: async (data: any) => {
    const response = await api.post("/templates", data);
    return response.data;
  },
  
  deleteTemplate: async (id: string) => {
    const response = await api.delete(`/templates/${id}`);
    return response.data;
  }
};
