"use client";

import { StatusBadge } from "@/components/status-badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type ActiveStatusValue = "Activo" | "Inactivo";

const statusTriggerClass: Record<ActiveStatusValue, string> = {
  Activo:
    "border-[var(--gob-exito-base)]/30 bg-success-muted text-success-foreground hover:bg-success-muted focus-visible:border-[var(--gob-exito-base)]/40 [&_svg]:text-success-foreground",
  Inactivo:
    "border-border bg-muted text-muted-foreground hover:bg-muted focus-visible:border-border [&_svg]:text-muted-foreground",
};

export function ActiveStatusControl({
  status,
  label,
  editable,
  disabled,
  onChange,
}: {
  status: ActiveStatusValue;
  label: string;
  editable: boolean;
  disabled?: boolean;
  onChange: (next: ActiveStatusValue) => void;
}) {
  if (!editable) {
    return <StatusBadge status={status} />;
  }

  return (
    <Select
      value={status}
      disabled={disabled}
      onValueChange={(v) => {
        if (v === "Activo" || v === "Inactivo") onChange(v);
      }}
    >
      <SelectTrigger
        size="sm"
        className={cn("w-[120px]", statusTriggerClass[status])}
        aria-label={`Estado de ${label}`}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="end">
        <SelectItem value="Activo">Activo</SelectItem>
        <SelectItem value="Inactivo">Inactivo</SelectItem>
      </SelectContent>
    </Select>
  );
}
