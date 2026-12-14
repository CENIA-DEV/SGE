"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  THEME_STORAGE_KEY,
  persistThemeCookie,
  type AppTheme,
} from "@/lib/theme";

type ThemeContextValue = {
  theme: AppTheme;
  resolvedTheme: AppTheme;
  setTheme: (theme: AppTheme | ((prev: AppTheme) => AppTheme)) => void;
  themes: AppTheme[];
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function applyTheme(theme: AppTheme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}

type ThemeProviderProps = {
  children: ReactNode;
  /** Theme read from cookie in the Server Component. */
  initialTheme?: AppTheme;
};

/**
 * Theme provider without <script> (React 19 / Next 16).
 * SSR and client start from the same `initialTheme` (cookie).
 */
export function ThemeProvider({
  children,
  initialTheme = "light",
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<AppTheme>(initialTheme);

  useEffect(() => {
    applyTheme(theme);
    persistThemeCookie(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  const setTheme = useCallback(
    (next: AppTheme | ((prev: AppTheme) => AppTheme)) => {
      setThemeState((prev) => (typeof next === "function" ? next(prev) : next));
    },
    [],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme: theme,
      setTheme,
      themes: ["light", "dark"],
    }),
    [theme, setTheme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      theme: "light" as AppTheme,
      resolvedTheme: "light" as AppTheme,
      setTheme: (() => {}) as ThemeContextValue["setTheme"],
      themes: ["light", "dark"] as AppTheme[],
    };
  }
  return ctx;
}
