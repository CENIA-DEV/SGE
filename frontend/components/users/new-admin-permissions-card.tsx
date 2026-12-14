"use client";

import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import type { NewAdminPermissionsState } from "@/components/users/use-new-admin-permissions";

export function NewAdminPermissionsCard({
  mode,
  permissions,
}: {
  mode: string;
  permissions: NewAdminPermissionsState;
}) {
  const {
    isGroupAdministrator,
    canCreateAdmins,
    setCanCreateAdmins,
    canCreateEvaluators,
    setCanCreateEvaluators,
    canManageAdminStatus,
    setCanManageAdminStatus,
    canManageEvaluatorStatus,
    setCanManageEvaluatorStatus,
    canEditEvaluatorProfiles,
    setCanEditEvaluatorProfiles,
    canManageWorkGroups,
    setCanManageWorkGroups,
    canViewAllWorkGroups,
    setCanViewAllWorkGroups,
    canViewAllProcesses,
    setCanViewAllProcesses,
    canGrantCreateAdmins,
    canGrantCreateEvaluators,
    canGrantManageAdminStatus,
    canGrantManageEvaluatorStatus,
    canGrantEditEvaluatorProfiles,
    canGrantManageWorkGroups,
    canGrantViewAllWorkGroups,
    canGrantViewAllProcesses,
  } = permissions;

  type PermissionKey = keyof NewAdminPermissionsState["permissionsPayload"];

  const isGroupPermission = (key: PermissionKey) =>
    key === "can_create_evaluators" ||
    key === "can_manage_evaluator_status" ||
    key === "can_edit_evaluator_profiles" ||
    key === "can_manage_work_groups";

  const isPermissionInteractive = (key: PermissionKey, canGrant: boolean) =>
    canGrant && (!isGroupAdministrator || isGroupPermission(key));

  const permissionClassName = (interactive: boolean) =>
    `border-border flex items-start gap-3 rounded-md border p-3 ${
      interactive ? "hover:bg-muted/40 cursor-pointer" : "opacity-60"
    }`;

  return (
    <Card className="border-border bg-card relative overflow-hidden p-6 shadow-none">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-foreground text-sm font-semibold">Permisos</h2>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {isGroupAdministrator
              ? "El administrador de grupo puede gestionar los procesos de sus grupos asignados. Los permisos de plataforma quedan deshabilitados."
              : mode === "masiva"
                ? "Estos permisos se aplicarán a toda la lista cargada."
                : "Define qué acciones podrá realizar este administrador."}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <label
          htmlFor="perm-admins"
          className={permissionClassName(
            isPermissionInteractive("can_create_admins", canGrantCreateAdmins),
          )}
        >
          <Checkbox
            id="perm-admins"
            checked={canCreateAdmins}
            disabled={
              !isPermissionInteractive(
                "can_create_admins",
                canGrantCreateAdmins,
              )
            }
            onCheckedChange={(v) => setCanCreateAdmins(Boolean(v))}
            className="mt-0.5"
          />
          <span className="min-w-0">
            <span className="text-foreground block text-sm font-medium">
              Permitir crear y editar administradores
            </span>
            <span className="text-muted-foreground block text-xs">
              Podrá dar de alta administradores y editar sus permisos.
            </span>
          </span>
        </label>

        <label
          htmlFor="perm-evaluators"
          className={permissionClassName(
            isPermissionInteractive(
              "can_create_evaluators",
              canGrantCreateEvaluators,
            ),
          )}
        >
          <Checkbox
            id="perm-evaluators"
            checked={canCreateEvaluators}
            disabled={
              !isPermissionInteractive(
                "can_create_evaluators",
                canGrantCreateEvaluators,
              )
            }
            onCheckedChange={(v) => setCanCreateEvaluators(Boolean(v))}
            className="mt-0.5"
          />
          <span className="min-w-0">
            <span className="text-foreground block text-sm font-medium">
              Permitir invitar evaluadores a grupos
            </span>
            <span className="text-muted-foreground block text-xs">
              Podrá dar de alta evaluadores al agregarlos a un grupo de trabajo.
            </span>
          </span>
        </label>

        <label
          htmlFor="perm-admin-status"
          className={permissionClassName(
            isPermissionInteractive(
              "can_manage_admin_status",
              canGrantManageAdminStatus,
            ),
          )}
        >
          <Checkbox
            id="perm-admin-status"
            checked={canManageAdminStatus}
            disabled={
              !isPermissionInteractive(
                "can_manage_admin_status",
                canGrantManageAdminStatus,
              )
            }
            onCheckedChange={(v) => setCanManageAdminStatus(Boolean(v))}
            className="mt-0.5"
          />
          <span className="min-w-0">
            <span className="text-foreground block text-sm font-medium">
              Permitir gestionar estado de administradores
            </span>
            <span className="text-muted-foreground block text-xs">
              Podrá activar o desactivar cuentas de administradores.
            </span>
          </span>
        </label>

        <label
          htmlFor="perm-evaluator-status"
          className={permissionClassName(
            isPermissionInteractive(
              "can_manage_evaluator_status",
              canGrantManageEvaluatorStatus,
            ),
          )}
        >
          <Checkbox
            id="perm-evaluator-status"
            checked={canManageEvaluatorStatus}
            disabled={
              !isPermissionInteractive(
                "can_manage_evaluator_status",
                canGrantManageEvaluatorStatus,
              )
            }
            onCheckedChange={(v) => setCanManageEvaluatorStatus(Boolean(v))}
            className="mt-0.5"
          />
          <span className="min-w-0">
            <span className="text-foreground block text-sm font-medium">
              Permitir gestionar estado de evaluadores
            </span>
            <span className="text-muted-foreground block text-xs">
              Podrá activar o desactivar cuentas de evaluadores.
            </span>
          </span>
        </label>

        <label
          htmlFor="perm-edit-evaluator-profiles"
          className={permissionClassName(
            isPermissionInteractive(
              "can_edit_evaluator_profiles",
              canGrantEditEvaluatorProfiles,
            ),
          )}
        >
          <Checkbox
            id="perm-edit-evaluator-profiles"
            checked={canEditEvaluatorProfiles}
            disabled={
              !isPermissionInteractive(
                "can_edit_evaluator_profiles",
                canGrantEditEvaluatorProfiles,
              )
            }
            onCheckedChange={(v) => setCanEditEvaluatorProfiles(Boolean(v))}
            className="mt-0.5"
          />
          <span className="min-w-0">
            <span className="text-foreground block text-sm font-medium">
              Permitir editar perfiles de evaluadores
            </span>
            <span className="text-muted-foreground block text-xs">
              Podrá modificar los datos de perfil de los evaluadores.
            </span>
          </span>
        </label>

        <label
          htmlFor="perm-manage-work-groups"
          className={permissionClassName(
            isPermissionInteractive(
              "can_manage_work_groups",
              canGrantManageWorkGroups,
            ),
          )}
        >
          <Checkbox
            id="perm-manage-work-groups"
            checked={canManageWorkGroups}
            disabled={
              !isPermissionInteractive(
                "can_manage_work_groups",
                canGrantManageWorkGroups,
              )
            }
            onCheckedChange={(v) => setCanManageWorkGroups(Boolean(v))}
            className="mt-0.5"
          />
          <span className="min-w-0">
            <span className="text-foreground block text-sm font-medium">
              Permitir administrar grupos de trabajo asignados
            </span>
            <span className="text-muted-foreground block text-xs">
              Podrá gestionar integrantes y los procesos de evaluación de los
              grupos que tenga asignados.
            </span>
          </span>
        </label>

        <label
          htmlFor="perm-view-work-groups"
          className={permissionClassName(
            isPermissionInteractive(
              "can_view_all_work_groups",
              canGrantViewAllWorkGroups,
            ),
          )}
        >
          <Checkbox
            id="perm-view-work-groups"
            checked={canViewAllWorkGroups}
            disabled={
              !isPermissionInteractive(
                "can_view_all_work_groups",
                canGrantViewAllWorkGroups,
              )
            }
            onCheckedChange={(v) => setCanViewAllWorkGroups(Boolean(v))}
            className="mt-0.5"
          />
          <span className="min-w-0">
            <span className="text-foreground block text-sm font-medium">
              Permitir ver todos los grupos de trabajo
            </span>
            <span className="text-muted-foreground block text-xs">
              Podrá consultar el listado y el detalle de todos los grupos.
            </span>
          </span>
        </label>

        <label
          htmlFor="perm-view-all-processes"
          className={permissionClassName(
            isPermissionInteractive(
              "can_view_all_processes",
              canGrantViewAllProcesses,
            ),
          )}
        >
          <Checkbox
            id="perm-view-all-processes"
            checked={canViewAllProcesses}
            disabled={
              !isPermissionInteractive(
                "can_view_all_processes",
                canGrantViewAllProcesses,
              )
            }
            onCheckedChange={(v) => setCanViewAllProcesses(Boolean(v))}
            className="mt-0.5"
          />
          <span className="min-w-0">
            <span className="text-foreground block text-sm font-medium">
              Gestionar todos los procesos
            </span>
            <span className="text-muted-foreground block text-xs">
              Podrá ver y editar todos los procesos de evaluación de la
              plataforma.
            </span>
          </span>
        </label>
      </div>
    </Card>
  );
}
