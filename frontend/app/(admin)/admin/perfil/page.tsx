"use client";

import { useEffect, useMemo, useState } from "react";
import { ChangePasswordDialog } from "@/components/change-password-form";
import { EditableProfileForm } from "@/components/editable-profile-form";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getMe, type AdminPermissions, type CurrentUser } from "@/lib/api";
import { formatDate } from "@/lib/session";

const PERMISSION_LABELS: { key: keyof AdminPermissions; label: string }[] = [
  {
    key: "can_create_admins",
    label: "Crear y editar administradores",
  },
  {
    key: "can_create_evaluators",
    label: "Invitar evaluadores a grupos",
  },
  {
    key: "can_manage_admin_status",
    label: "Gestionar estado de administradores",
  },
  {
    key: "can_manage_evaluator_status",
    label: "Gestionar estado de evaluadores",
  },
  {
    key: "can_edit_evaluator_profiles",
    label: "Editar perfiles de evaluadores",
  },
  {
    key: "can_manage_work_groups",
    label: "Crear y administrar grupos de trabajo",
  },
  {
    key: "can_view_all_work_groups",
    label: "Ver todos los grupos de trabajo",
  },
  {
    key: "can_view_all_processes",
    label: "Gestionar todos los procesos",
  },
];

export default function AdminProfilePage() {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getMe()
      .then(setUser)
      .finally(() => setLoading(false));
  }, []);

  const permissionLabels = useMemo(() => {
    if (!user) return [];
    if (user.is_superuser) return ["Superadmin de plataforma"];
    return [
      "Administrador de grupo",
      ...PERMISSION_LABELS.filter((p) => Boolean(user[p.key])).map(
        (p) => p.label,
      ),
    ];
  }, [user]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
          Cuenta
        </p>
        <h1 className="text-foreground mt-1 text-2xl font-semibold tracking-tight">
          Mi perfil
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Actualiza tu información institucional. El correo no se puede
          modificar.
          {!loading && user?.created_at ? (
            <> · Cuenta creada el {formatDate(user.created_at)}</>
          ) : null}
        </p>
      </div>

      <Card className="border-border bg-card p-6 shadow-none">
        <h2 className="text-foreground text-sm font-semibold">
          Datos del administrador
        </h2>
        {loading || !user ? (
          <p className="text-muted-foreground mt-4 text-sm">Cargando perfil…</p>
        ) : (
          <div className="mt-4">
            <EditableProfileForm key={user.id} user={user} onSaved={setUser} />
          </div>
        )}
      </Card>

      <Card className="border-border bg-card p-6 shadow-none">
        <h2 className="text-foreground text-sm font-semibold">Permisos</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Acciones especiales que puedes realizar en la plataforma.
        </p>
        {loading ? (
          <p className="text-muted-foreground mt-4 text-sm">Cargando…</p>
        ) : permissionLabels.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {permissionLabels.map((label) => (
              <Badge
                key={label}
                variant="outline"
                className="text-xs font-medium"
              >
                {label}
              </Badge>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground mt-4 text-sm">
            No cuentas con permisos adicionales.
          </p>
        )}
      </Card>

      <Card className="border-border bg-card p-6 shadow-none">
        <h2 className="text-foreground text-sm font-semibold">Seguridad</h2>
        <ChangePasswordDialog />
      </Card>
    </div>
  );
}
