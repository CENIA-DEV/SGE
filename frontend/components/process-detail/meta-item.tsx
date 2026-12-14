import { cn } from "@/lib/utils";

export function MetaItem({
  icon: Icon,
  label,
  value,
  tone = "default",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  tone?: "default" | "muted" | "warning" | "success";
}) {
  return (
    <div className="flex items-start gap-3">
      <div
        className={cn(
          "mt-0.5 flex h-8 w-8 items-center justify-center rounded-md",
          tone === "warning" &&
            "bg-amber-500/15 text-amber-800 dark:text-amber-200",
          tone === "success" &&
            "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
          tone === "muted" && "bg-muted text-muted-foreground",
          tone === "default" && "bg-primary/10 text-primary",
        )}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <p className="text-muted-foreground text-xs">{label}</p>
        <p
          className={cn(
            "text-sm font-semibold",
            tone === "warning" && "text-amber-800 dark:text-amber-200",
            tone === "success" && "text-emerald-700 dark:text-emerald-300",
            tone === "muted" && "text-muted-foreground",
            tone === "default" && "text-foreground",
          )}
        >
          {value}
        </p>
      </div>
    </div>
  );
}
