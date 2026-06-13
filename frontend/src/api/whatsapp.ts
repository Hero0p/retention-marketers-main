import { api } from "./axios";

export const whatsappApi = {
  getStatus: async () => {
    const response = await api.get("/whatsapp/status");
    return response.data;
  },
  
  connect: async (data: { whatsapp_phone_number_id: string; whatsapp_access_token: string }) => {
    const response = await api.post("/whatsapp/connect", data);
    return response.data;
  }
};
