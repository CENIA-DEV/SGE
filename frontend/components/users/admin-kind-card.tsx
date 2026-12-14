"use client";

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function AdminKindCard({
  isGroupAdministrator,
  selectGroupAdministrator,
  selectPlatformSuperadmin,
}: {
  isGroupAdministrator: boolean;
  selectGroupAdministrator: () => void;
  selectPlatformSuperadmin: () => void;
}) {
  return (
    <Card className="border-border bg-card p-5 shadow-none">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-foreground text-sm font-semibold">
            Tipo de administrador
          </h2>
        </div>
        <Badge variant={isGroupAdministrator ? "secondary" : "default"}>
          {isGroupAdministrator
            ? "Administrador de grupo"
            : "Superadmin de plataforma"}
        </Badge>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={selectGroupAdministrator}
          className={`rounded-md border p-4 text-left transition-colors ${
            isGroupAdministrator
              ? "border-primary bg-primary/5"
              : "border-border hover:bg-muted/40"
          }`}
        >
          <span className="text-foreground block text-sm font-semibold">
            Administrador de grupo
          </span>
          <span className="text-muted-foreground mt-1 block text-xs">
            Gestiona los grupos que se le asignen, sus integrantes y los
            procesos de esos grupos. No puede ver ni crear administradores, ni
            dar de alta evaluadores fuera de un grupo.
          </span>
        </button>
        <button
          type="button"
          onClick={selectPlatformSuperadmin}
          className={`rounded-md border p-4 text-left transition-colors ${
            !isGroupAdministrator
              ? "border-primary bg-primary/5"
              : "border-border hover:bg-muted/40"
          }`}
        >
          <span className="text-foreground block text-sm font-semibold">
            Superadmin de plataforma
          </span>
          <span className="text-muted-foreground mt-1 block text-xs">
            Tiene todos los permisos y alcance sobre toda la plataforma.
          </span>
        </button>
      </div>
    </Card>
  );
}
