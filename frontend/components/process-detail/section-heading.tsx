import type { LucideIcon } from "lucide-react";

/** Icon + title (+ optional subtitle) used across process detail cards. */
export function SectionHeading({
  icon: Icon,
  title,
  subtitle,
  action,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-center gap-2">
        <div className="bg-primary/10 text-primary flex h-8 w-8 items-center justify-center rounded-md">
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-foreground text-sm font-semibold">{title}</h2>
          {subtitle ? (
            <p className="text-muted-foreground text-xs">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {action}
    </div>
  );
}
