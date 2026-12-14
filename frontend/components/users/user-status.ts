import type { PlatformUser } from "@/lib/api";
import { compareText, dateMs, type SortDir } from "@/components/directory";
import type { ActiveStatusValue } from "@/components/active-status-control";

export type StatusValue = ActiveStatusValue;
export type SortKey = "name" | "institution" | "created_at" | "created_by";

export function statusOf(user: PlatformUser): StatusValue {
  return user.is_active ? "Activo" : "Inactivo";
}

export function compareUsers(
  a: PlatformUser,
  b: PlatformUser,
  key: SortKey,
  dir: SortDir,
): number {
  let diff = 0;
  if (key === "created_at") {
    diff = dateMs(a.created_at) - dateMs(b.created_at);
  } else if (key === "institution") {
    diff = compareText(a.institution ?? "", b.institution ?? "");
  } else if (key === "created_by") {
    diff = compareText(a.created_by_name ?? "", b.created_by_name ?? "");
  } else {
    diff = compareText(a.name, b.name);
  }
  if (diff === 0 && key !== "name") {
    diff = compareText(a.name, b.name);
  }
  return dir === "asc" ? diff : -diff;
}

export const SORT_DIRECTION_LABEL: Record<SortKey, Record<SortDir, string>> = {
  name: { asc: "A–Z", desc: "Z–A" },
  institution: { asc: "A–Z", desc: "Z–A" },
  created_by: { asc: "A–Z", desc: "Z–A" },
  created_at: { asc: "Más antiguos", desc: "Más recientes" },
};
