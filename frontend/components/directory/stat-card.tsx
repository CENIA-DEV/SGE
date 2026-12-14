"use client";

import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";

export function DirectoryStatCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
}) {
  return (
    <Card className="border-border bg-card gob-elevation-1 relative overflow-hidden px-5 py-4">
      <div className="bg-primary absolute inset-y-0 left-0 w-1" />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-xs">{label}</p>
          <p className="text-foreground mt-1 text-3xl font-semibold tracking-tight">
            {value}
          </p>
          <p className="text-muted-foreground mt-1 text-xs">{hint}</p>
        </div>
        <div className="bg-primary/10 text-primary flex h-10 w-10 items-center justify-center rounded-md">
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}
