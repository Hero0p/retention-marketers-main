import { create } from "zustand";

export type Theme = "light" | "dark" | "system";
const KEY = "rm-theme";

function readTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

const media = typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)") : null;

function apply(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && !!media?.matches);
  document.documentElement.classList.toggle("dark", dark);
  return dark;
}

interface ThemeState {
  theme: Theme;
  isDark: boolean;
  setTheme: (t: Theme) => void;
}

export const useThemeStore = create<ThemeState>((set, get) => {
  const initial = readTheme();
  media?.addEventListener("change", () => {
    if (get().theme === "system") set({ isDark: apply("system") });
  });
  return {
    theme: initial,
    isDark: apply(initial),
    setTheme: (theme) => {
      try {
        localStorage.setItem(KEY, theme);
      } catch {
        /* storage unavailable – theme still applies for this session */
      }
      set({ theme, isDark: apply(theme) });
    },
  };
});
