import type { EvaluationProcess } from "@/lib/api";
import { compareText, dateMs, type SortDir } from "@/components/directory";

export type SortKey = "code" | "name" | "status" | "created_at" | "created_by";

export const SORT_DIRECTION_LABEL: Record<SortKey, Record<SortDir, string>> = {
  code: { asc: "A–Z", desc: "Z–A" },
  name: { asc: "A–Z", desc: "Z–A" },
  status: { asc: "A–Z", desc: "Z–A" },
  created_by: { asc: "A–Z", desc: "Z–A" },
  created_at: { asc: "Más antiguos", desc: "Más recientes" },
};
export function compareProcesses(
  a: EvaluationProcess,
  b: EvaluationProcess,
  key: SortKey,
  dir: SortDir,
): number {
  let diff = 0;
  if (key === "created_at") {
    diff = dateMs(a.created_at) - dateMs(b.created_at);
  } else if (key === "created_by") {
    diff = compareText(a.created_by_name ?? "", b.created_by_name ?? "");
  } else if (key === "status") {
    diff = compareText(a.status, b.status);
  } else if (key === "code") {
    diff = compareText(a.code, b.code);
  } else {
    diff = compareText(a.name, b.name);
  }
  if (diff === 0 && key !== "name") {
    diff = compareText(a.name, b.name);
  }
  return dir === "asc" ? diff : -diff;
}

export type ProcessSection = {
  id: string;
  title: string;
  processes: EvaluationProcess[];
};

/**
 * Groups processes by work group (a process in several groups appears in each),
 * sorted by group name, with ungrouped processes in a trailing section.
 */
export function groupProcessesByWorkGroup(
  filtered: EvaluationProcess[],
): ProcessSection[] {
  const byGroup = new Map<string, ProcessSection>();
  const ungrouped: EvaluationProcess[] = [];

  for (const process of filtered) {
    const groups = process.work_groups ?? [];
    if (groups.length === 0) {
      ungrouped.push(process);
      continue;
    }
    for (const group of groups) {
      const existing = byGroup.get(group.id);
      if (existing) {
        if (!existing.processes.some((row) => row.id === process.id)) {
          existing.processes.push(process);
        }
      } else {
        byGroup.set(group.id, {
          id: group.id,
          title: group.name,
          processes: [process],
        });
      }
    }
  }

  const sections = Array.from(byGroup.values()).sort((a, b) =>
    a.title.localeCompare(b.title, "es", { sensitivity: "base" }),
  );
  if (ungrouped.length > 0) {
    sections.push({
      id: "__ungrouped__",
      title: "Sin grupo de trabajo",
      processes: ungrouped,
    });
  }
  return sections;
}
