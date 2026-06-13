import { create } from "zustand";

interface DashboardState {
  overview: any | null;
  funnel: any | null;
  recentReplies: any[] | null;
  setOverview: (data: any) => void;
  setFunnel: (data: any) => void;
  setRecentReplies: (data: any[]) => void;
}

export const useDashboardStore = create<DashboardState>((set) => ({
  overview: null,
  funnel: null,
  recentReplies: null,
  setOverview: (data) => set({ overview: data }),
  setFunnel: (data) => set({ funnel: data }),
  setRecentReplies: (data) => set({ recentReplies: data }),
}));
