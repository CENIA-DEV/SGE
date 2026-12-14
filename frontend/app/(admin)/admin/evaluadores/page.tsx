"use client";

import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import {
  adminListUsers,
  getMe,
  type CurrentUser,
  type PlatformUser,
} from "@/lib/api";
import { UsersDirectory, type StatusValue } from "@/components/users-directory";
import { useUserStatusUpdate } from "@/components/use-user-status-update";

function canCreateEvaluators(user: CurrentUser | null): boolean {
  return Boolean(user?.is_superuser || user?.can_create_evaluators);
}

function canManageEvaluatorStatus(user: CurrentUser | null): boolean {
  return Boolean(user?.is_superuser || user?.can_manage_evaluator_status);
}

function canEditEvaluatorProfiles(user: CurrentUser | null): boolean {
  return Boolean(user?.is_superuser || user?.can_edit_evaluator_profiles);
}

export default function AdminEvaluatorsPage() {
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [me, setMe] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const { updatingId, updateStatus } = useUserStatusUpdate(setUsers);

  useEffect(() => {
    let active = true;
    Promise.all([adminListUsers("evaluador"), getMe()])
      .then(([data, current]) => {
        if (!active) return;
        setUsers(data);
        setMe(current);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const changeStatus = async (user: PlatformUser, next: StatusValue) => {
    if (!canManageEvaluatorStatus(me)) return;

    await updateStatus(user, next);
  };

  return (
    <UsersDirectory
      title="Evaluadores"
      description={
        me?.is_superuser
          ? "Administra al equipo de evaluadores del servicio y da de alta nuevos perfiles."
          : "Consulta los evaluadores de tus grupos de trabajo. Al agregar uno nuevo deberás asignarlo a un grupo que administras."
      }
      createLabel="Agregar evaluador"
      createHref="/admin/evaluadores/nuevo"
      createIcon={UserPlus}
      canCreate={canCreateEvaluators(me)}
      canEditStatus={canManageEvaluatorStatus(me)}
      users={users}
      loading={loading}
      emptyDescription={
        me?.is_superuser
          ? "Ajusta la búsqueda o crea un nuevo evaluador."
          : "Aún no hay evaluadores en tus grupos de trabajo."
      }
      loadingLabel="Cargando evaluadores…"
      singularLabel="Evaluador"
      pluralLabel="evaluadores"
      updatingId={updatingId}
      editor={me}
      canEditProfile={canEditEvaluatorProfiles(me)}
      onUserUpdated={(updated) => {
        setUsers((prev) =>
          prev.map((u) => (u.id === updated.id ? updated : u)),
        );
      }}
      onStatusChange={(user, next) => {
        void changeStatus(user, next);
      }}
    />
  );
}
