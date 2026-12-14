import { useState } from "react";
import type { CurrentUser } from "@/lib/api";

/**
 * Permission flags for a new administrator, with the presets for each admin
 * kind and the grants the current user is allowed to hand out.
 */
export function useNewAdminPermissions(me: CurrentUser | null) {
  const [adminKind, setAdminKind] = useState<"group" | "superadmin">("group");
  const [canCreateAdmins, setCanCreateAdmins] = useState(false);
  const [canCreateEvaluators, setCanCreateEvaluators] = useState(true);
  const [canManageAdminStatus, setCanManageAdminStatus] = useState(false);
  const [canManageEvaluatorStatus, setCanManageEvaluatorStatus] =
    useState(true);
  const [canEditEvaluatorProfiles, setCanEditEvaluatorProfiles] =
    useState(true);
  const [canManageWorkGroups, setCanManageWorkGroups] = useState(true);
  const [canViewAllWorkGroups, setCanViewAllWorkGroups] = useState(false);
  const [canViewAllProcesses, setCanViewAllProcesses] = useState(false);

  const isGroupAdministrator = adminKind === "group";

  const canGrantCreateAdmins = Boolean(
    me?.is_superuser || me?.can_create_admins,
  );
  const canGrantCreateEvaluators = Boolean(
    me?.is_superuser || me?.can_create_evaluators,
  );
  const canGrantManageAdminStatus = Boolean(
    me?.is_superuser || me?.can_manage_admin_status,
  );
  const canGrantManageEvaluatorStatus = Boolean(
    me?.is_superuser || me?.can_manage_evaluator_status,
  );
  const canGrantEditEvaluatorProfiles = Boolean(
    me?.is_superuser || me?.can_edit_evaluator_profiles,
  );
  const canGrantManageWorkGroups = Boolean(
    me?.is_superuser || me?.can_manage_work_groups,
  );
  const canGrantViewAllWorkGroups = Boolean(
    me?.is_superuser || me?.can_view_all_work_groups,
  );
  const canGrantViewAllProcesses = Boolean(
    me?.is_superuser || me?.can_view_all_processes,
  );

  const setAllGrantablePermissions = (value: boolean) => {
    if (canGrantCreateAdmins) setCanCreateAdmins(value);
    if (canGrantCreateEvaluators) setCanCreateEvaluators(value);
    if (canGrantManageAdminStatus) setCanManageAdminStatus(value);
    if (canGrantManageEvaluatorStatus) setCanManageEvaluatorStatus(value);
    if (canGrantEditEvaluatorProfiles) setCanEditEvaluatorProfiles(value);
    if (canGrantManageWorkGroups) setCanManageWorkGroups(value);
    if (canGrantViewAllWorkGroups) setCanViewAllWorkGroups(value);
    if (canGrantViewAllProcesses) setCanViewAllProcesses(value);
  };

  const selectGroupAdministrator = () => {
    setAdminKind("group");
    setCanCreateAdmins(false);
    setCanCreateEvaluators(true);
    setCanManageAdminStatus(false);
    setCanManageEvaluatorStatus(true);
    setCanEditEvaluatorProfiles(true);
    setCanManageWorkGroups(true);
    setCanViewAllWorkGroups(false);
    setCanViewAllProcesses(false);
  };

  const selectPlatformSuperadmin = () => {
    setAdminKind("superadmin");
    setAllGrantablePermissions(true);
  };

  const permissionsPayload = {
    can_create_admins: canCreateAdmins,
    can_create_evaluators: canCreateEvaluators,
    can_manage_admin_status: canManageAdminStatus,
    can_manage_evaluator_status: canManageEvaluatorStatus,
    can_edit_evaluator_profiles: canEditEvaluatorProfiles,
    can_manage_work_groups: canManageWorkGroups,
    can_view_all_work_groups: canViewAllWorkGroups,
    can_view_all_processes: canViewAllProcesses,
  };

  return {
    adminKind,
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
    selectGroupAdministrator,
    selectPlatformSuperadmin,
    permissionsPayload,
  };
}

export type NewAdminPermissionsState = ReturnType<
  typeof useNewAdminPermissions
>;
