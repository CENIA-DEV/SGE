"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldPlus } from "lucide-react";
import {
  adminListUsers,
  getMe,
  type CurrentUser,
  type PlatformUser,
} from "@/lib/api";
import { UsersDirectory, type StatusValue } from "@/components/users-directory";
import { useUserStatusUpdate } from "@/components/use-user-status-update";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

function canCreateAdmins(user: CurrentUser | null): boolean {
  return Boolean(user?.is_superuser);
}

function canManageAdminStatus(user: CurrentUser | null): boolean {
  return Boolean(user?.is_superuser);
}

function PermissionBadges({ user }: { user: PlatformUser }) {
  if (user.is_superuser) {
    return (
      <Badge variant="outline" className="text-xs font-medium">
        Superadmin
      </Badge>
    );
  }

  return (
    <Badge variant="secondary" className="text-xs font-medium">
      Administrador de grupo
    </Badge>
  );
}

export default function AdminAdministratorsPage() {
  const router = useRouter();
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [me, setMe] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const { updatingId, updateStatus } = useUserStatusUpdate(setUsers);

  useEffect(() => {
    let active = true;
    Promise.all([adminListUsers("admin"), getMe()])
      .then(([data, current]) => {
        if (!active) return;
        if (current && !current.is_superuser) {
          toast.error("Solo un superadmin puede ver administradores.");
          router.replace("/admin");
          return;
        }
        setUsers(data);
        setMe(current);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const changeStatus = async (user: PlatformUser, next: StatusValue) => {
    if (!canManageAdminStatus(me)) return;
    if (me?.id === user.id) {
      toast.error("No puedes cambiar tu propio estado.");
      return;
    }
    if (user.is_superuser && !me?.is_superuser) {
      toast.error("No puedes cambiar el estado de un superadministrador.");
      return;
    }

    await updateStatus(user, next);
  };

  return (
    <UsersDirectory
      title="Administradores"
      description="Gestiona a las personas con acceso administrativo a la plataforma."
      createLabel="Agregar administrador"
      createHref="/admin/administradores/nuevo"
      createIcon={ShieldPlus}
      canCreate={canCreateAdmins(me)}
      canEditStatus={canManageAdminStatus(me)}
      users={users}
      loading={loading}
      emptyDescription="Ajusta la búsqueda o crea un nuevo administrador."
      loadingLabel="Cargando administradores…"
      singularLabel="Administrador"
      pluralLabel="administradores"
      showPermissions
      renderExtra={(u) => <PermissionBadges key={u.id} user={u} />}
      isStatusLocked={(user) =>
        me?.id === user.id || Boolean(user.is_superuser && !me?.is_superuser)
      }
      updatingId={updatingId}
      editor={me}
      canEditPermissions={canCreateAdmins(me)}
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
