"use client";

import { useState, type FormEvent } from "react";
import { Mail } from "lucide-react";
import {
  adminUpdatePermissions,
  adminUpdateUserProfile,
  type CurrentUser,
  type PlatformUser,
  type ProfileUpdatePayload,
} from "@/lib/api";
import { formatDate, initialsFromName, roleLabel, toRole } from "@/lib/session";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "sonner";
import {
  permissionLabels,
  permissionsFromUser,
  profileFromUser,
} from "@/components/users/user-profile-helpers";
import { UserProfileSection } from "@/components/users/user-profile-section";
import { UserPermissionsSection } from "@/components/users/user-permissions-section";

function UserProfileSheetBody({
  user,
  editor,
  canEditPermissions,
  canEditProfile,
  onUserUpdated,
  onOpenCreatedBy,
}: {
  user: PlatformUser;
  editor?: CurrentUser | null;
  canEditPermissions: boolean;
  canEditProfile: boolean;
  onUserUpdated?: (user: PlatformUser) => void;
  onOpenCreatedBy?: (createdById: string) => void;
}) {
  const [permDraft, setPermDraft] = useState(() => permissionsFromUser(user));
  const [profileDraft, setProfileDraft] = useState(() => profileFromUser(user));
  const [savingPerms, setSavingPerms] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);

  const role = toRole(user.role);
  const status = user.is_active ? "Activo" : "Inactivo";
  const permissions = permissionLabels(user);

  const editablePerms =
    canEditPermissions &&
    role === "admin" &&
    Boolean(editor) &&
    editor!.is_superuser &&
    editor!.id !== user.id &&
    (editor!.is_superuser || !user.is_superuser);

  const editableProfile = canEditProfile && role === "evaluador";

  const permsDirty =
    editablePerms &&
    (permDraft.can_create_admins !== user.can_create_admins ||
      permDraft.can_create_evaluators !== user.can_create_evaluators ||
      permDraft.can_manage_admin_status !== user.can_manage_admin_status ||
      permDraft.can_manage_evaluator_status !==
        user.can_manage_evaluator_status ||
      permDraft.can_edit_evaluator_profiles !==
        user.can_edit_evaluator_profiles ||
      permDraft.can_manage_work_groups !== user.can_manage_work_groups ||
      permDraft.can_view_all_work_groups !== user.can_view_all_work_groups ||
      permDraft.can_view_all_processes !== user.can_view_all_processes);

  const baseline = profileFromUser(user);
  const profileDirty =
    editableProfile &&
    (profileDraft.name !== baseline.name ||
      profileDraft.rut !== baseline.rut ||
      profileDraft.position !== baseline.position ||
      profileDraft.institution !== baseline.institution ||
      profileDraft.unit !== baseline.unit ||
      profileDraft.phone !== baseline.phone);

  const savePermissions = async () => {
    if (!editablePerms || !permsDirty || savingPerms) return;
    setSavingPerms(true);
    const result = await adminUpdatePermissions(user.id, permDraft);
    setSavingPerms(false);

    if (!result.ok || !result.user) {
      toast.error(result.error ?? "No se pudieron guardar los permisos.");
      return;
    }

    setPermDraft(permissionsFromUser(result.user));
    onUserUpdated?.(result.user);
    toast.success("Permisos actualizados correctamente.");
  };

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!editableProfile || !editingProfile || !profileDirty || savingProfile)
      return;

    if (!profileDraft.name.trim()) {
      setProfileError("El nombre es obligatorio.");
      return;
    }

    const payload: ProfileUpdatePayload = {
      name: profileDraft.name.trim(),
      rut: profileDraft.rut.trim() || undefined,
      position: profileDraft.position.trim() || undefined,
      institution: profileDraft.institution.trim() || undefined,
      unit: profileDraft.unit.trim() || undefined,
      phone: profileDraft.phone.trim() || undefined,
    };

    setSavingProfile(true);
    setProfileError(null);
    const result = await adminUpdateUserProfile(user.id, payload);
    setSavingProfile(false);

    if (!result.ok || !result.user) {
      const message = result.error ?? "No se pudo guardar el perfil.";
      setProfileError(message);
      toast.error(message);
      return;
    }

    setProfileDraft(profileFromUser(result.user));
    setEditingProfile(false);
    onUserUpdated?.(result.user);
    toast.success("Perfil actualizado correctamente.");
  };

  const cancelEditProfile = () => {
    setProfileDraft(profileFromUser(user));
    setProfileError(null);
    setEditingProfile(false);
  };

  return (
    <>
      <SheetHeader className="border-border border-b pb-4">
        <div className="flex items-start gap-3 pr-8">
          <div className="bg-primary/10 text-primary flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
            {initialsFromName(user.name)}
          </div>
          <div className="min-w-0">
            <SheetTitle className="truncate text-lg font-semibold">
              {user.name}
            </SheetTitle>
            <SheetDescription className="mt-1 flex items-center gap-1 truncate">
              <Mail className="h-3.5 w-3.5 shrink-0" />
              {user.email}
            </SheetDescription>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" className="text-xs font-medium">
                {roleLabel(role)}
              </Badge>
              <StatusBadge status={status} />
            </div>
            <p className="text-muted-foreground mt-2 text-xs">
              Cuenta creada el {formatDate(user.created_at)}
              {user.created_by_name ? (
                <>
                  {" · Habilitado por "}
                  {user.created_by_id && onOpenCreatedBy ? (
                    <button
                      type="button"
                      className="gob-link-primary cursor-pointer font-medium"
                      onClick={() => onOpenCreatedBy(user.created_by_id!)}
                    >
                      {user.created_by_name}
                    </button>
                  ) : (
                    user.created_by_name
                  )}
                </>
              ) : null}
            </p>
          </div>
        </div>
      </SheetHeader>

      <div className="space-y-6 overflow-y-auto px-4 pb-6">
        <UserProfileSection
          user={user}
          editableProfile={editableProfile}
          editingProfile={editingProfile}
          setEditingProfile={setEditingProfile}
          profileDraft={profileDraft}
          setProfileDraft={setProfileDraft}
          profileError={profileError}
          setProfileError={setProfileError}
          savingProfile={savingProfile}
          profileDirty={profileDirty}
          saveProfile={saveProfile}
          cancelEditProfile={cancelEditProfile}
        />

        {role === "admin" && (
          <UserPermissionsSection
            editor={editor}
            editablePerms={editablePerms}
            permDraft={permDraft}
            setPermDraft={setPermDraft}
            savingPerms={savingPerms}
            permsDirty={permsDirty}
            savePermissions={savePermissions}
            permissions={permissions}
          />
        )}
      </div>
    </>
  );
}

export function UserProfileSheet({
  user,
  open,
  onOpenChange,
  editor,
  canEditPermissions = false,
  canEditProfile = false,
  onUserUpdated,
  onOpenCreatedBy,
}: {
  user: PlatformUser | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editor?: CurrentUser | null;
  canEditPermissions?: boolean;
  canEditProfile?: boolean;
  onUserUpdated?: (user: PlatformUser) => void;
  onOpenCreatedBy?: (createdById: string) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        {user ? (
          <UserProfileSheetBody
            key={user.id}
            user={user}
            editor={editor}
            canEditPermissions={canEditPermissions}
            canEditProfile={canEditProfile}
            onUserUpdated={onUserUpdated}
            onOpenCreatedBy={onOpenCreatedBy}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
