import { create } from "zustand";

interface CampaignState {
  campaigns: any[];
  total: number;
  currentCampaign: any | null;
  setCampaigns: (campaigns: any[], total: number) => void;
  setCurrentCampaign: (campaign: any) => void;
}

export const useCampaignStore = create<CampaignState>((set) => ({
  campaigns: [],
  total: 0,
  currentCampaign: null,
  setCampaigns: (campaigns, total) => set({ campaigns, total }),
  setCurrentCampaign: (campaign) => set({ currentCampaign: campaign }),
}));
