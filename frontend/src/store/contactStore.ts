import { create } from "zustand";

interface ContactState {
  contacts: any[];
  total: number;
  stats: any | null;
  setContacts: (contacts: any[], total: number) => void;
  setStats: (stats: any) => void;
}

export const useContactStore = create<ContactState>((set) => ({
  contacts: [],
  total: 0,
  stats: null,
  setContacts: (contacts, total) => set({ contacts, total }),
  setStats: (stats) => set({ stats }),
}));
