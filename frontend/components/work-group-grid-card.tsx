"use client";

import type { ReactNode } from "react";
import { Users } from "lucide-react";
import type { WorkGroup } from "@/lib/api";
import { StatusBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";

function statusOf(group: WorkGroup): "Activo" | "Inactivo" {
  return group.is_active ? "Activo" : "Inactivo";
}

export function WorkGroupGridCard({
  group,
  onOpen,
  meta,
}: {
  group: WorkGroup;
  onOpen: () => void;
  /** Extra lines under the description (e.g. creado por). */
  meta?: ReactNode;
}) {
  const inactive = !group.is_active;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      className={cn(
        "border-border gob-card-lift gob-card-lift-hover group flex cursor-pointer flex-col overflow-hidden rounded-xl border text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
        inactive
          ? "bg-muted/40 hover:bg-muted/55"
          : "bg-card hover:border-primary/35",
      )}
    >
      <div
        className={cn(
          "relative h-28 w-full overflow-hidden",
          inactive && "grayscale",
        )}
        aria-hidden
      >
        <div className="absolute inset-0 bg-[linear-gradient(135deg,var(--gob-primario-darken-4,#00135A)_0%,var(--gob-primario-base,#0F69C4)_55%,var(--gob-primario-lighten-1,#4282E0)_100%)]" />
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
            backgroundSize: "14px 14px",
          }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,oklch(1_0_0_/_0.22),transparent_55%)]" />
      </div>

      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col p-4",
          inactive && "opacity-70",
        )}
      >
        <p
          className={cn(
            "line-clamp-2 text-sm font-semibold",
            inactive ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {group.name}
        </p>
        {group.description ? (
          <p className="text-muted-foreground mt-1 line-clamp-2 text-xs">
            {group.description}
          </p>
        ) : null}
        {meta ? <div className="mt-2 space-y-1">{meta}</div> : null}
        <div className="mt-auto flex w-full items-end justify-between gap-2 pt-4">
          <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <Users className="h-3.5 w-3.5" />
            {group.member_count} integrante
            {group.member_count === 1 ? "" : "s"}
          </p>
          <StatusBadge status={statusOf(group)} />
        </div>
      </div>
    </div>
  );
}
