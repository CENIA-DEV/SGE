export type StatusFilter = "todos" | "Activo" | "Inactivo";
export type AdminTypeFilter = "todos" | "superadmin" | "grupo";
export type SortDir = "asc" | "desc";
export type ViewMode = "table" | "grid";

export function dateMs(value: string | null | undefined): number {
  if (!value) return 0;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export function compareText(a: string, b: string): number {
  return a.localeCompare(b, "es", { sensitivity: "base" });
}
