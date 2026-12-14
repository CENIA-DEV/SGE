import type { AdminPermissions, CurrentUser, PlatformUser } from "@/lib/api";

export const PERMISSION_OPTIONS: {
  key: keyof AdminPermissions;
  label: string;
  description: string;
}[] = [
  {
    key: "can_create_admins",
    label: "Crear y editar administradores",
    description: "Podrá dar de alta administradores y editar sus permisos.",
  },
  {
    key: "can_create_evaluators",
    label: "Invitar evaluadores a grupos",
    description:
      "Podrá dar de alta evaluadores al agregarlos a un grupo de trabajo.",
  },
  {
    key: "can_manage_admin_status",
    label: "Gestionar estado de administradores",
    description: "Podrá activar o desactivar cuentas de administradores.",
  },
  {
    key: "can_manage_evaluator_status",
    label: "Gestionar estado de evaluadores",
    description: "Podrá activar o desactivar cuentas de evaluadores.",
  },
  {
    key: "can_edit_evaluator_profiles",
    label: "Editar perfiles de evaluadores",
    description: "Podrá modificar los datos de perfil de los evaluadores.",
  },
  {
    key: "can_manage_work_groups",
    label: "Crear y administrar grupos de trabajo",
    description:
      "Podrá crear grupos, editarlos y agregar o quitar integrantes.",
  },
  {
    key: "can_view_all_work_groups",
    label: "Ver todos los grupos de trabajo",
    description: "Podrá consultar el listado y el detalle de todos los grupos.",
  },
  {
    key: "can_view_all_processes",
    label: "Gestionar todos los procesos",
    description:
      "Podrá ver y editar todos los procesos de evaluación de la plataforma.",
  },
];

export function permissionsFromUser(user: PlatformUser): AdminPermissions {
  return {
    can_create_admins: user.can_create_admins,
    can_create_evaluators: user.can_create_evaluators,
    can_manage_admin_status: user.can_manage_admin_status,
    can_manage_evaluator_status: user.can_manage_evaluator_status,
    can_edit_evaluator_profiles: user.can_edit_evaluator_profiles,
    can_manage_work_groups: user.can_manage_work_groups,
    can_view_all_work_groups: user.can_view_all_work_groups,
    can_view_all_processes: user.can_view_all_processes,
  };
}

export function profileFromUser(user: PlatformUser) {
  return {
    name: user.name ?? "",
    rut: user.rut ?? "",
    position: user.position ?? "",
    institution: user.institution ?? "",
    unit: user.unit ?? "",
    phone: user.phone ?? "",
  };
}

export type ProfileDraft = ReturnType<typeof profileFromUser>;

export function permissionLabels(user: PlatformUser): string[] {
  const hasAllPermissions = PERMISSION_OPTIONS.every(
    (option) => user[option.key],
  );
  return user.is_superuser || hasAllPermissions
    ? ["Superadmin de plataforma"]
    : ["Administrador de grupo"];
}

export function canGrant(editor: CurrentUser | null | undefined): boolean {
  if (!editor) return false;
  return Boolean(editor.is_superuser);
}
