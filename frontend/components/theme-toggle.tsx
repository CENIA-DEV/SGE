"use client";

import { useTheme } from "@/components/theme-provider";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

type ThemeToggleProps = {
  className?: string;
};

/**
 * Light ↔ dark toggle. Same markup on SSR and client (no mismatch).
 */
export function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const isDark = (resolvedTheme ?? theme) === "dark";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      title={isDark ? "Modo claro" : "Modo oscuro"}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className={cn(
        "hover:bg-accent hover:text-foreground text-muted-foreground border-border bg-muted relative inline-flex h-9 w-[3.25rem] shrink-0 cursor-pointer items-center rounded-full border px-0.5 transition-colors",
        className,
      )}
    >
      <span
        className={cn(
          "bg-card text-foreground ring-border flex size-7 items-center justify-center rounded-full shadow-sm ring-1 transition-transform duration-200",
          isDark ? "translate-x-[1.35rem]" : "translate-x-0",
        )}
      >
        {isDark ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}
      </span>
    </button>
  );
}
