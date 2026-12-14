import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type AlertTone =
  "primary" | "info" | "success" | "warning" | "error" | "neutral";

const TONES: Record<AlertTone, string> = {
  primary: "border-primary/25 bg-primary/5 text-primary",
  /** gob.cl «info» palette, for notes that are not the page's main action. */
  info: "border-[var(--gob-info-base)]/30 bg-info-muted text-[var(--gob-info-darken-2,#1976d2)]",
  success: "border-success/40 bg-success-muted text-success-foreground",
  /** Yellow, non-blocking: what is left out but does not stop the run. */
  warning: "border-caution/50 bg-caution-muted text-foreground",
  error: "border-destructive/30 bg-destructive/5 text-destructive",
  neutral: "border-border bg-surface text-muted-foreground",
};

/**
 * Bordered notice used across the process detail: the evaluation-in-progress
 * note, the failed-run explanation and the read-only warnings all share this
 * shape, so they stay visually consistent as copy changes.
 */
export function ProcessAlert({
  icon: Icon,
  title,
  children,
  tone = "neutral",
  className,
}: {
  icon: LucideIcon;
  title?: string;
  children: React.ReactNode;
  tone?: AlertTone;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-md border px-3 py-2.5 text-sm",
        TONES[tone],
        className,
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1 space-y-1">
        {title ? <p className="font-medium">{title}</p> : null}
        {children}
      </div>
    </div>
  );
}
