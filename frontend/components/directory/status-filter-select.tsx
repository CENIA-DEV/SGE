"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { StatusFilter } from "@/components/directory/types";

const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  todos: "Todos los estados",
  Activo: "Activos",
  Inactivo: "Inactivos",
};

export function StatusFilterSelect({
  value,
  onChange,
  className,
}: {
  value: StatusFilter;
  onChange: (value: StatusFilter) => void;
  className?: string;
}) {
  return (
    <Select
      value={value}
      onValueChange={(v) => {
        if (v === "todos" || v === "Activo" || v === "Inactivo") onChange(v);
      }}
    >
      <SelectTrigger
        size="lg"
        className={
          className ??
          "border-input bg-card box-border w-44 rounded-[var(--gob-radius-m)]"
        }
        aria-label="Filtrar por estado"
      >
        <SelectValue>{STATUS_FILTER_LABELS[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="end">
        <SelectItem value="todos">Todos los estados</SelectItem>
        <SelectItem value="Activo">Activos</SelectItem>
        <SelectItem value="Inactivo">Inactivos</SelectItem>
      </SelectContent>
    </Select>
  );
}
