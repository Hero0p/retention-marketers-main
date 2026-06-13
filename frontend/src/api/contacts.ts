import { api } from "./axios";

export const contactsApi = {
  getContacts: async (skip = 0, limit = 100, search = "") => {
    const response = await api.get("/contacts", {
      params: { skip, limit, search }
    });
    return response.data;
  },
  
  uploadCsv: async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    
    const response = await api.post("/contacts/upload", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
    return response.data;
  },
  
  deleteContact: async (id: string) => {
    const response = await api.delete(`/contacts/${id}`);
    return response.data;
  },
  
  getStats: async () => {
    const response = await api.get("/contacts/stats");
    return response.data;
  }
};
