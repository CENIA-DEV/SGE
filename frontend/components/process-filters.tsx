"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { EvaluationProcessStatus } from "@/lib/api";

export type ProcessStatusFilter = "todos" | EvaluationProcessStatus;
export type ProcessCreatedSort = "recent" | "oldest";

const STATUS_LABELS: Record<EvaluationProcessStatus, string> = {
  draft: "Borrador",
  eval_ready: "Listo para evaluar",
  in_evaluation: "En evaluación",
  completed: "Evaluación finalizada",
  archived: "Archivado",
};

export function processStatusLabel(status: string) {
  return STATUS_LABELS[status as EvaluationProcessStatus] ?? status;
}

export function ProcessStatusFilterSelect({
  value,
  onChange,
}: {
  value: ProcessStatusFilter;
  onChange: (value: ProcessStatusFilter) => void;
}) {
  return (
    <Select
      value={value}
      onValueChange={(v) => {
        if (
          v === "todos" ||
          v === "draft" ||
          v === "eval_ready" ||
          v === "in_evaluation" ||
          v === "completed" ||
          v === "archived"
        ) {
          onChange(v);
        }
      }}
    >
      <SelectTrigger
        size="lg"
        className="border-input bg-card box-border w-48 rounded-[var(--gob-radius-m)]"
      >
        <SelectValue>
          {(val) =>
            typeof val === "string" && val !== "todos"
              ? processStatusLabel(val)
              : "Todos los estados"
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="end">
        <SelectItem value="todos">Todos los estados</SelectItem>
        {(Object.keys(STATUS_LABELS) as EvaluationProcessStatus[]).map(
          (key) => (
            <SelectItem key={key} value={key}>
              {STATUS_LABELS[key]}
            </SelectItem>
          ),
        )}
      </SelectContent>
    </Select>
  );
}

export function ProcessCreatedSortSelect({
  value,
  onChange,
}: {
  value: ProcessCreatedSort;
  onChange: (value: ProcessCreatedSort) => void;
}) {
  return (
    <Select
      value={value}
      onValueChange={(v) => {
        if (v === "recent" || v === "oldest") onChange(v);
      }}
      items={{
        recent: "Más recientes",
        oldest: "Más antiguos",
      }}
    >
      <SelectTrigger
        size="lg"
        className="border-input bg-card box-border w-44 rounded-[var(--gob-radius-m)]"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="end">
        <SelectItem value="recent">Más recientes</SelectItem>
        <SelectItem value="oldest">Más antiguos</SelectItem>
      </SelectContent>
    </Select>
  );
}
