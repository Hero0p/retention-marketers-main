import { create } from "zustand";

/** Opens / closes the guide from anywhere (topbar button, account menu, dashboard). */
export const useGuideStore = create<{ open: boolean; setOpen: (open: boolean) => void }>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));

export const openGuide = () => useGuideStore.getState().setOpen(true);

// "Seen" is remembered per user on this browser, so the guide opens automatically once.
const seenKey = (userKey: string) => `rm-guide-seen:${userKey}`;

export function hasSeenGuide(userKey: string) {
  try {
    return localStorage.getItem(seenKey(userKey)) === "1";
  } catch {
    return true; // storage blocked: don't keep popping up
  }
}

export function markGuideSeen(userKey: string) {
  try {
    localStorage.setItem(seenKey(userKey), "1");
  } catch {
    // ignore
  }
}
