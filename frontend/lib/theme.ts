export const THEME_STORAGE_KEY = "sge-theme";

export type AppTheme = "light" | "dark";

export function isAppTheme(value: unknown): value is AppTheme {
  return value === "light" || value === "dark";
}

/** Persistence in cookie (SSR) + localStorage (client). */
export function persistThemeCookie(theme: AppTheme) {
  document.cookie = `${THEME_STORAGE_KEY}=${theme}; path=/; max-age=31536000; SameSite=Lax`;
}
