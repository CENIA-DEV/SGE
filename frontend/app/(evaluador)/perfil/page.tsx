"use client";

import { useEffect, useState } from "react";
import { ChangePasswordDialog } from "@/components/change-password-form";
import { EditableProfileForm } from "@/components/editable-profile-form";
import { Card } from "@/components/ui/card";
import { getMe, type CurrentUser } from "@/lib/api";
import { formatDate } from "@/lib/session";

export default function ProfilePage() {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getMe()
      .then(setUser)
      .finally(() => setLoading(false));
  }, []);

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
          Puedes actualizar tu teléfono. Para modificar otros datos, contacta a
          un administrador.
          {!loading && user?.created_at ? (
            <> · Cuenta creada el {formatDate(user.created_at)}</>
          ) : null}
        </p>
      </div>

      <Card className="border-border bg-card p-6 shadow-none">
        <h2 className="text-foreground text-sm font-semibold">
          Datos del evaluador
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
        <h2 className="text-foreground text-sm font-semibold">Seguridad</h2>
        <ChangePasswordDialog />
      </Card>
    </div>
  );
}
