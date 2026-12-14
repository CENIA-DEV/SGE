"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AdminTypeFilter } from "@/components/directory/types";

const ADMIN_TYPE_FILTER_LABELS: Record<AdminTypeFilter, string> = {
  todos: "Todos los tipos",
  superadmin: "Superadmin",
  grupo: "Administrador de grupo",
};

export function AdminTypeFilterSelect({
  value,
  onChange,
  className,
}: {
  value: AdminTypeFilter;
  onChange: (value: AdminTypeFilter) => void;
  className?: string;
}) {
  return (
    <Select
      value={value}
      onValueChange={(v) => {
        if (v === "todos" || v === "superadmin" || v === "grupo") onChange(v);
      }}
    >
      <SelectTrigger
        size="lg"
        className={
          className ??
          "border-input bg-card box-border w-56 rounded-[var(--gob-radius-m)]"
        }
        aria-label="Filtrar por tipo de administrador"
      >
        <SelectValue>{ADMIN_TYPE_FILTER_LABELS[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="end">
        <SelectItem value="todos">Todos los tipos</SelectItem>
        <SelectItem value="superadmin">Superadmin</SelectItem>
        <SelectItem value="grupo">Administrador de grupo</SelectItem>
      </SelectContent>
    </Select>
  );
}
