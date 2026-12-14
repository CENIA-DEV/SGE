"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import { adminSetUserStatus, type PlatformUser } from "@/lib/api";
import type { ActiveStatusValue } from "@/components/active-status-control";

/**
 * Activates/deactivates a user from a directory list: tracks the row being
 * saved, patches it into `setUsers` and toasts the outcome. Callers run their
 * own permission checks before calling `updateStatus`.
 */
export function useUserStatusUpdate(
  setUsers: Dispatch<SetStateAction<PlatformUser[]>>,
) {
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const updateStatus = async (user: PlatformUser, next: ActiveStatusValue) => {
    if (updatingId) return;
    const nextActive = next === "Activo";
    if (user.is_active === nextActive) return;

    setUpdatingId(user.id);
    const result = await adminSetUserStatus(user.id, nextActive);
    setUpdatingId(null);

    const updated = result.user;
    if (!result.ok || !updated) {
      toast.error(result.error ?? "No se pudo actualizar el estado.");
      return;
    }

    setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
    toast.success(
      nextActive
        ? `${user.name} quedó activo.`
        : `${user.name} quedó inactivo.`,
    );
  };

  return { updatingId, updateStatus };
}
