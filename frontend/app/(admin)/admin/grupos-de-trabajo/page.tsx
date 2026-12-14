"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import {
  adminListWorkGroups,
  adminUpdateWorkGroup,
  getMe,
  type CurrentUser,
  type WorkGroup,
} from "@/lib/api";
import {
  WorkGroupsDirectory,
  type ActiveStatusValue,
} from "@/components/work-groups-directory";
import { toast } from "sonner";

function canAccessWorkGroups(user: CurrentUser | null): boolean {
  return Boolean(
    user?.is_superuser ||
    user?.can_manage_work_groups ||
    user?.can_view_all_work_groups,
  );
}

function canManageWorkGroups(user: CurrentUser | null): boolean {
  return Boolean(user?.is_superuser || user?.can_manage_work_groups);
}

export default function AdminWorkGroupsPage() {
  const router = useRouter();
  const [me, setMe] = useState<CurrentUser | null>(null);
  const [groups, setGroups] = useState<WorkGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getMe(), adminListWorkGroups()])
      .then(([user, data]) => {
        if (!active) return;
        setMe(user);
        if (!canAccessWorkGroups(user)) {
          toast.error("No tienes permiso para ver grupos de trabajo.");
          router.replace("/admin");
          return;
        }
        setGroups(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const manage = useMemo(() => canManageWorkGroups(me), [me]);

  const changeStatus = async (group: WorkGroup, next: ActiveStatusValue) => {
    if (!manage || updatingId) return;

    const nextActive = next === "Activo";
    if (group.is_active === nextActive) return;

    setUpdatingId(group.id);
    const result = await adminUpdateWorkGroup(group.id, {
      is_active: nextActive,
    });
    setUpdatingId(null);

    if (!result.ok || !result.group) {
      toast.error(result.error ?? "No se pudo actualizar el estado.");
      return;
    }

    setGroups((prev) =>
      prev.map((g) =>
        g.id === group.id
          ? {
              ...g,
              is_active: result.group!.is_active,
            }
          : g,
      ),
    );
    toast.success(
      nextActive
        ? `${group.name} quedó activo.`
        : `${group.name} quedó inactivo.`,
    );
  };

  return (
    <WorkGroupsDirectory
      groups={groups}
      loading={loading}
      canCreate={Boolean(me?.is_superuser)}
      createIcon={Plus}
      editor={me}
      canEditStatus={manage}
      updatingId={updatingId}
      onStatusChange={(group, next) => {
        void changeStatus(group, next);
      }}
    />
  );
}
