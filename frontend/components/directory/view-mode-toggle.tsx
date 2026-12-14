"use client";

import { LayoutGrid, LayoutList } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ViewMode } from "@/components/directory/types";

export function ViewModeToggle({
  value,
  onChange,
}: {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}) {
  return (
    <div className="border-border flex rounded-lg border p-0.5">
      <Button
        type="button"
        variant={value === "table" ? "secondary" : "ghost"}
        size="icon-sm"
        aria-label="Vista tabla"
        aria-pressed={value === "table"}
        onClick={() => onChange("table")}
      >
        <LayoutList className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant={value === "grid" ? "secondary" : "ghost"}
        size="icon-sm"
        aria-label="Vista grilla"
        aria-pressed={value === "grid"}
        onClick={() => onChange("grid")}
      >
        <LayoutGrid className="h-4 w-4" />
      </Button>
    </div>
  );
}
