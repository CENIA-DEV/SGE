"use client";

import type { Dispatch, SetStateAction } from "react";
import type { AdminPermissions, CurrentUser } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  canGrant,
  PERMISSION_OPTIONS,
} from "@/components/users/user-profile-helpers";

export function UserPermissionsSection({
  editor,
  editablePerms,
  permDraft,
  setPermDraft,
  savingPerms,
  permsDirty,
  savePermissions,
  permissions,
}: {
  editor?: CurrentUser | null;
  editablePerms: boolean;
  permDraft: AdminPermissions;
  setPermDraft: Dispatch<SetStateAction<AdminPermissions>>;
  savingPerms: boolean;
  permsDirty: boolean;
  savePermissions: () => Promise<void>;
  permissions: string[];
}) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-foreground text-sm font-semibold">Permisos</h3>
        {editablePerms && (
          <p className="text-muted-foreground mt-0.5 text-xs">
            Solo puedes modificar los permisos que tú también tienes.
          </p>
        )}
      </div>

      {editablePerms ? (
        <div className="space-y-2">
          {PERMISSION_OPTIONS.map((option) => {
            const grantable = canGrant(editor);
            return (
              <label
                key={option.key}
                htmlFor={`edit-${option.key}`}
                className={`border-border flex items-start gap-3 rounded-md border p-3 ${
                  grantable ? "hover:bg-muted/40 cursor-pointer" : "opacity-60"
                }`}
              >
                <Checkbox
                  id={`edit-${option.key}`}
                  checked={permDraft[option.key]}
                  disabled={!grantable || savingPerms}
                  onCheckedChange={(v) =>
                    setPermDraft((prev) => ({
                      ...prev,
                      [option.key]: Boolean(v),
                    }))
                  }
                  className="mt-0.5"
                />
                <span className="min-w-0">
                  <span className="text-foreground block text-sm font-medium">
                    {option.label}
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    {option.description}
                  </span>
                </span>
              </label>
            );
          })}

          <div className="flex justify-end pt-2">
            <Button
              type="button"
              size="sm"
              disabled={!permsDirty || savingPerms}
              onClick={() => void savePermissions()}
            >
              {savingPerms ? "Guardando…" : "Guardar permisos"}
            </Button>
          </div>
        </div>
      ) : permissions.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {permissions.map((label) => (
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
        <p className="text-muted-foreground text-sm">
          Sin permisos de gestión asignados.
        </p>
      )}
    </section>
  );
}
