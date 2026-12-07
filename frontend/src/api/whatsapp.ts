import { api } from "./axios";
import type { WhatsAppStatus } from "../lib/types";

export const whatsappApi = {
  getStatus: async (verify = false): Promise<WhatsAppStatus> => {
    const response = await api.get("/whatsapp/status", { params: verify ? { verify: true } : undefined });
    return response.data;
  },

  connect: async (data: { phone_number_id: string; access_token: string }) => {
    const response = await api.post("/whatsapp/connect", data);
    return response.data;
  },

  disconnect: async () => {
    const response = await api.delete("/whatsapp/connect");
    return response.data;
  },
};
