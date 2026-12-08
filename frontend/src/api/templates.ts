import { api } from "./axios";
import type { Template } from "../lib/types";

export interface TemplateInput {
  template_name: string;
  meta_template_name: string;
  message_body: string;
  language_code: string;
  header_image_url?: string | null;
  body_variables?: string[] | null;
}

export const templatesApi = {
  getTemplates: async (): Promise<Template[]> => {
    const response = await api.get("/templates");
    return response.data;
  },

  getTemplate: async (id: string): Promise<Template> => {
    const response = await api.get(`/templates/${id}`);
    return response.data;
  },

  createTemplate: async (data: TemplateInput): Promise<Template> => {
    const response = await api.post("/templates", data);
    return response.data;
  },

  deleteTemplate: async (id: string) => {
    await api.delete(`/templates/${id}`);
  },
};
