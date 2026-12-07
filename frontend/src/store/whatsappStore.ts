import { create } from "zustand";
import { whatsappApi } from "../api/whatsapp";
import type { WhatsAppStatus } from "../lib/types";

interface WhatsAppState {
  status: WhatsAppStatus | null;
  loading: boolean;
  /** verify=true also checks the credentials against Meta (slower). */
  refresh: (verify?: boolean) => Promise<WhatsAppStatus | null>;
}

export const useWhatsAppStore = create<WhatsAppState>((set) => ({
  status: null,
  loading: false,
  refresh: async (verify = false) => {
    set({ loading: true });
    try {
      const status = await whatsappApi.getStatus(verify);
      set({ status });
      return status;
    } catch {
      return null;
    } finally {
      set({ loading: false });
    }
  },
}));
