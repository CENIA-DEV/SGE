/** Role helpers shared across the app. Auth itself is handled by the FastAPI backend. */
export type Role = "admin" | "evaluador";

/** Normalize any role-ish value to a known Role, defaulting to evaluador. */
export function toRole(value: string | null | undefined): Role {
  return value === "admin" ? "admin" : "evaluador";
}

/** Landing path for a given role. */
export function homePathForRole(role: Role): string {
  return role === "admin" ? "/admin" : "/panel";
}

/** Human-readable role label shown in the UI. */
export function roleLabel(role: Role): string {
  return role === "admin" ? "Administrador" : "Evaluador";
}

/** Two-letter initials derived from a display name. */
export function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Append " (yo)" to a name when it belongs to the current user. */
export function withSelfSuffix(
  name: string,
  id: string | null | undefined,
  currentUserId: string | null | undefined,
): string {
  return id && currentUserId && id === currentUserId ? `${name} (yo)` : name;
}

/** Format an ISO date for UI display (es-CL). */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("es-CL", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Format an ISO date+time for UI display (es-CL). */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("es-CL", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
