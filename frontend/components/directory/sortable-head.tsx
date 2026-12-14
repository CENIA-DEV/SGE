"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { TableHead } from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { SortDir } from "@/components/directory/types";

export function SortableHead<K extends string>({
  label,
  column,
  sortKey,
  sortDir,
  onSort,
  directionLabels,
  className,
  adornment,
  compact = false,
}: {
  label: string;
  column: K;
  sortKey: K;
  sortDir: SortDir;
  onSort: (column: K) => void;
  directionLabels: Record<K, Record<SortDir, string>>;
  className?: string;
  /** Rendered inside the same header cell, next to the sort button. */
  adornment?: React.ReactNode;
  /**
   * Narrower header for tight tables: drops the direction badge (the arrow and
   * the tooltip still convey it) and uses smaller text and padding.
   */
  compact?: boolean;
}) {
  const active = sortKey === column;
  const direction = directionLabels[column][sortDir];
  const nextDirection =
    directionLabels[column][sortDir === "asc" ? "desc" : "asc"];
  const Icon = !active ? ArrowUpDown : sortDir === "asc" ? ArrowUp : ArrowDown;
  const tooltip = active
    ? `Orden actual: ${direction}. Clic para cambiar a ${nextDirection}.`
    : `Clic para ordenar por ${label.toLowerCase()}`;

  return (
    <TableHead
      aria-sort={
        active ? (sortDir === "asc" ? "ascending" : "descending") : "none"
      }
      className={cn("p-0", className)}
    >
      <div className="flex items-center">
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                onClick={() => onSort(column)}
                className={cn(
                  "group focus-visible:ring-ring/50 flex h-10 w-full min-w-0 flex-1 cursor-pointer items-center text-left transition-colors outline-none focus-visible:ring-2",
                  compact ? "gap-1 px-1.5 text-xs" : "gap-1.5 px-2 text-sm",
                  active
                    ? "bg-primary/5 text-foreground font-semibold"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                )}
                aria-label={tooltip}
              />
            }
          >
            <span className="truncate">{label}</span>
            {active && !compact ? (
              <span className="bg-primary/10 text-primary rounded px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap">
                {direction}
              </span>
            ) : null}
            <Icon
              className={cn(
                "ml-auto h-3.5 w-3.5 shrink-0 transition-opacity",
                active
                  ? "text-primary opacity-100"
                  : "opacity-40 group-hover:opacity-80",
              )}
              aria-hidden
            />
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {tooltip}
          </TooltipContent>
        </Tooltip>
        {adornment}
      </div>
    </TableHead>
  );
}
