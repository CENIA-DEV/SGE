"use client";

import { useParams, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  adminAddWorkGroupMembers,
  adminGetUser,
  adminGetWorkGroup,
  adminListUsers,
  adminListWorkGroups,
  adminRemoveWorkGroupMember,
  adminUpdateWorkGroup,
  getMe,
  type CurrentUser,
  type PlatformUser,
  type WorkGroupDetail,
} from "@/lib/api";
import {
  toSelectedManagers,
  type SelectedGroupManager,
} from "@/components/work-group-managers-picker";
import { WorkGroupMembersDirectory } from "@/components/work-group-members-directory";
import { WorkGroupWorkspaceTabs } from "@/components/work-group-workspace-tabs";
import { UserProfileSheet } from "@/components/user-profile-sheet";
import { toast } from "sonner";
import { WorkGroupDetailHeader } from "@/components/work-group-detail/work-group-detail-header";
import { WorkGroupMetaCard } from "@/components/work-group-detail/work-group-meta-card";
import {
  WorkGroupAddMembers,
  type EvaluatorOption,
} from "@/components/work-group-detail/work-group-add-members";

function canAccess(user: CurrentUser | null): boolean {
  return Boolean(
    user?.is_superuser ||
    user?.can_manage_work_groups ||
    user?.can_view_all_work_groups,
  );
}

function canManage(user: CurrentUser | null): boolean {
  return Boolean(user?.is_superuser || user?.can_manage_work_groups);
}

export default function AdminWorkGroupDetailPage() {
  const params = useParams<{ id: string }>();
  const groupId = params.id;
  const router = useRouter();

  const [me, setMe] = useState<CurrentUser | null>(null);
  const [group, setGroup] = useState<WorkGroupDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [selectedEvaluator, setSelectedEvaluator] =
    useState<EvaluatorOption | null>(null);
  const [evaluators, setEvaluators] = useState<PlatformUser[]>([]);
  const [administrators, setAdministrators] = useState<PlatformUser[]>([]);
  const [managers, setManagers] = useState<SelectedGroupManager[]>([]);
  const [bulkEmails, setBulkEmails] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [addMode, setAddMode] = useState("individual");
  const [workspaceTab, setWorkspaceTab] = useState("integrantes");
  const [selectedUser, setSelectedUser] = useState<PlatformUser | null>(null);
  const [openingCreatedBy, setOpeningCreatedBy] = useState(false);

  const manage = useMemo(() => canManage(me), [me]);
  const canEditPermissions = Boolean(me?.is_superuser || me?.can_create_admins);
  const canEditProfile = Boolean(
    me?.is_superuser || me?.can_edit_evaluator_profiles,
  );

  const openCreatedBy = async (createdById: string) => {
    if (openingCreatedBy) return;
    if (selectedUser?.id === createdById) return;

    setOpeningCreatedBy(true);
    const creator = await adminGetUser(createdById);
    setOpeningCreatedBy(false);

    if (!creator) {
      toast.error("No se pudo abrir el perfil de quien creó el grupo.");
      return;
    }
    setSelectedUser(creator);
  };

  const memberIds = useMemo(
    () => new Set(group?.members.map((m) => m.user_id) ?? []),
    [group],
  );

  const evaluatorOptions = useMemo<EvaluatorOption[]>(
    () =>
      evaluators
        .filter((user) => user.is_active && !memberIds.has(user.id))
        .map((user) => ({
          id: user.id,
          email: user.email,
          name: user.name,
          label: `${user.name} · ${user.email}`,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, "es")),
    [evaluators, memberIds],
  );

  const reload = useCallback(async () => {
    const data = await adminGetWorkGroup(groupId);
    setGroup(data);
    if (data) {
      setName(data.name);
      setDescription(data.description ?? "");
      setManagers(toSelectedManagers(data.managers ?? []));
    }
  }, [groupId]);

  useEffect(() => {
    let active = true;
    getMe()
      .then(async (user) => {
        if (!active) return;
        if (!canAccess(user)) {
          toast.error("No tienes permiso para ver este grupo.");
          router.replace("/admin");
          return;
        }
        setMe(user);
        const [data, users] = await Promise.all([
          adminGetWorkGroup(groupId),
          adminListUsers(
            "evaluador",
            user?.is_superuser ? { forGroupAssignment: true } : undefined,
          ),
        ]);
        if (!active) return;
        setEvaluators(users);
        if (!data) {
          toast.error("Grupo no encontrado.");
          router.replace("/admin/grupos-de-trabajo");
          return;
        }
        setGroup(data);
        setName(data.name);
        setDescription(data.description ?? "");
        setManagers(toSelectedManagers(data.managers ?? []));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [groupId, router]);

  useEffect(() => {
    if (!me?.is_superuser) return;
    Promise.all([adminListUsers("admin"), adminListWorkGroups()]).then(
      ([users, groups]) => {
        const assignedElsewhere = new Set(
          groups
            .filter((item) => item.id !== groupId)
            .flatMap((item) =>
              (item.managers ?? [])
                .filter((manager) => !manager.is_superuser)
                .map((manager) => manager.user_id),
            ),
        );
        setAdministrators(
          users.filter(
            (user) =>
              user.is_active &&
              (user.is_superuser || !assignedElsewhere.has(user.id)),
          ),
        );
      },
    );
  }, [groupId, me?.is_superuser]);

  const saveMeta = async (e: FormEvent) => {
    e.preventDefault();
    if (!manage || !group || saving) return;
    if (me?.is_superuser && managers.length === 0) {
      toast.error("Debes asignar al menos un administrador.");
      return;
    }
    setSaving(true);
    const result = await adminUpdateWorkGroup(group.id, {
      name: name.trim(),
      description: description.trim() || null,
      ...(me?.is_superuser
        ? { managed_by_ids: managers.map((manager) => manager.user_id) }
        : {}),
    });
    setSaving(false);
    if (!result.ok || !result.group) {
      toast.error(result.error ?? "No se pudo guardar.");
      return;
    }
    setGroup(result.group);
    setManagers(toSelectedManagers(result.group.managers ?? []));
    toast.success("Grupo actualizado.");
  };

  const toggleActive = async () => {
    if (!manage || !group || saving) return;
    setSaving(true);
    const result = await adminUpdateWorkGroup(group.id, {
      is_active: !group.is_active,
    });
    setSaving(false);
    if (!result.ok || !result.group) {
      toast.error(result.error ?? "No se pudo actualizar el estado.");
      return;
    }
    setGroup(result.group);
    toast.success(
      result.group.is_active ? "Grupo activado." : "Grupo desactivado.",
    );
  };

  const addMembers = async (emails: string[]) => {
    if (!manage || !group || adding || emails.length === 0) return;
    setAdding(true);
    const result = await adminAddWorkGroupMembers(group.id, emails);
    setAdding(false);
    if (!result.ok || !result.result) {
      toast.error(result.error ?? "No se pudieron agregar integrantes.");
      return;
    }
    const { added, failed } = result.result;
    if (added.length > 0) {
      toast.success(
        added.length === 1
          ? "Integrante agregado. Se envió un correo de aviso."
          : `${added.length} integrantes agregados. Se enviaron correos de aviso.`,
      );
      setSelectedEvaluator(null);
      setBulkEmails([]);
      await reload();
    }
    if (failed.length > 0) {
      toast.error(
        failed.length === 1
          ? `${failed[0].email}: ${failed[0].error}`
          : `${failed.length} correos no se pudieron agregar.`,
      );
    }
  };

  const onAddIndividual = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedEvaluator) return;
    await addMembers([selectedEvaluator.email]);
  };

  const onAddBulk = async () => {
    await addMembers(bulkEmails);
  };

  const removeMember = async (userId: string, memberName: string) => {
    if (!manage || !group || removingId) return;
    setRemovingId(userId);
    const result = await adminRemoveWorkGroupMember(group.id, userId);
    setRemovingId(null);
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo quitar al integrante.");
      return;
    }
    toast.success(`${memberName} fue quitado del grupo.`);
    await reload();
  };

  if (loading) {
    return <p className="text-muted-foreground text-sm">Cargando grupo…</p>;
  }

  if (!group) return null;

  return (
    <div className="page-enter space-y-6">
      <WorkGroupDetailHeader
        group={group}
        manage={manage}
        saving={saving}
        openCreatedBy={openCreatedBy}
        toggleActive={toggleActive}
      />

      <WorkGroupMetaCard
        group={group}
        me={me}
        manage={manage}
        name={name}
        setName={setName}
        description={description}
        setDescription={setDescription}
        administrators={administrators}
        managers={managers}
        setManagers={setManagers}
        saving={saving}
        saveMeta={saveMeta}
      />

      <WorkGroupWorkspaceTabs
        groupId={group.id}
        value={workspaceTab}
        onValueChange={setWorkspaceTab}
        forAdmin
        integrantes={
          <div className="space-y-5">
            {manage ? (
              <WorkGroupAddMembers
                me={me}
                addMode={addMode}
                setAddMode={setAddMode}
                evaluatorOptions={evaluatorOptions}
                selectedEvaluator={selectedEvaluator}
                setSelectedEvaluator={setSelectedEvaluator}
                bulkEmails={bulkEmails}
                setBulkEmails={setBulkEmails}
                adding={adding}
                onAddIndividual={onAddIndividual}
                onAddBulk={onAddBulk}
              />
            ) : null}

            <WorkGroupMembersDirectory
              members={group.members}
              canManage={manage}
              removingId={removingId}
              onRemove={removeMember}
            />
          </div>
        }
      />

      <UserProfileSheet
        user={selectedUser}
        open={selectedUser !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedUser(null);
        }}
        editor={me}
        canEditPermissions={canEditPermissions}
        canEditProfile={canEditProfile}
        onOpenCreatedBy={openCreatedBy}
        onUserUpdated={(updated) => setSelectedUser(updated)}
      />
    </div>
  );
}
