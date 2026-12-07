import { api } from "./axios";
import type { Contact, ContactUploadResult } from "../lib/types";

export interface ContactListResponse {
  contacts: Contact[];
  total: number;
  page: number;
  limit: number;
}

export const contactsApi = {
  getContacts: async (page = 1, limit = 25, search = ""): Promise<ContactListResponse> => {
    const response = await api.get("/contacts", {
      params: { page, limit, ...(search.trim() ? { search: search.trim() } : {}) },
    });
    return response.data;
  },

  uploadCsv: async (file: File): Promise<ContactUploadResult> => {
    const formData = new FormData();
    formData.append("file", file);
    const response = await api.post("/contacts/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return response.data;
  },

  deleteContact: async (id: string) => {
    await api.delete(`/contacts/${id}`);
  },

  getStats: async (): Promise<{ total_contacts: number }> => {
    const response = await api.get("/contacts/stats");
    return response.data;
  },
};
