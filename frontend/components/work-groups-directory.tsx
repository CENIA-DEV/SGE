"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Network,
  Plus,
  UserCheck,
  UserMinus,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { CurrentUser, PlatformUser, WorkGroup } from "@/lib/api";
import { adminGetUser } from "@/lib/api";
import { formatDate, initialsFromName } from "@/lib/session";
import {
  DirectoryStatCard,
  SortableHead,
  StatusFilterSelect,
  ViewModeToggle,
} from "@/components/directory";
import { CreatedByLink } from "@/components/created-by-link";
import {
  ActiveStatusControl,
  type ActiveStatusValue,
} from "@/components/active-status-control";
import { UserProfileSheet } from "@/components/user-profile-sheet";
import { WorkGroupGridCard } from "@/components/work-group-grid-card";
import {
  useWorkGroupList,
  WORK_GROUP_SORT_LABELS,
  WorkGroupNameCell,
  WorkGroupResults,
  workGroupRowClass,
  workGroupStatus,
} from "@/components/work-groups-list";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchField } from "@/components/ui/search-field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export type { ActiveStatusValue };

/** The group's managing admins as comma-separated profile links. */
function ManagerLinks({
  group,
  onOpen,
}: {
  group: WorkGroup;
  onOpen: (userId: string) => void;
}) {
  return (group.managers ?? []).map((manager, index) => (
    <span key={manager.user_id}>
      {index > 0 ? ", " : null}
      <CreatedByLink name={manager.name} id={manager.user_id} onOpen={onOpen} />
    </span>
  ));
}

export function WorkGroupsDirectory({
  groups,
  loading,
  canCreate,
  createHref = "/admin/grupos-de-trabajo/nuevo",
  createLabel = "Nuevo grupo",
  createIcon: CreateIcon = Plus,
  editor = null,
  canEditStatus = false,
  updatingId = null,
  onStatusChange,
}: {
  groups: WorkGroup[];
  loading: boolean;
  canCreate: boolean;
  createHref?: string;
  createLabel?: string;
  createIcon?: LucideIcon;
  editor?: CurrentUser | null;
  canEditStatus?: boolean;
  updatingId?: string | null;
  onStatusChange?: (group: WorkGroup, next: ActiveStatusValue) => void;
}) {
  const router = useRouter();
  const {
    query,
    setQuery,
    filter,
    setFilter,
    viewMode,
    setViewMode,
    sortKey,
    sortDir,
    onSort,
    filtered,
    activeCount,
    inactiveCount,
  } = useWorkGroupList(groups, {
    initialSort: "created_at",
    initialDir: "desc",
    searchManagers: true,
  });
  const [selectedUser, setSelectedUser] = useState<PlatformUser | null>(null);
  const [openingCreatedBy, setOpeningCreatedBy] = useState(false);

  const canEditPermissions = Boolean(
    editor?.is_superuser || editor?.can_create_admins,
  );
  const canEditProfile = Boolean(
    editor?.is_superuser || editor?.can_edit_evaluator_profiles,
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

  const openGroup = (id: string) => {
    router.push(`/admin/grupos-de-trabajo/${id}`);
  };

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">
            Grupos de trabajo
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Organiza evaluadores en grupos de trabajo.
          </p>
        </div>
        {canCreate ? (
          <Link href={createHref} className={cn(buttonVariants(), "gap-2")}>
            <CreateIcon className="h-4 w-4" />
            {createLabel}
          </Link>
        ) : null}
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <DirectoryStatCard
          label="Total grupos"
          value={groups.length}
          hint="Registrados en la plataforma"
          icon={Network}
        />
        <DirectoryStatCard
          label="Activos"
          value={activeCount}
          hint="Con uso habilitado"
          icon={UserCheck}
        />
        <DirectoryStatCard
          label="Inactivos"
          value={inactiveCount}
          hint="Sin uso activo"
          icon={UserMinus}
        />
      </section>

      <Card className="border-border bg-card gob-elevation-1 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <SearchField
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, descripción o creador…"
            className="min-w-[240px] flex-1"
            aria-label="Buscar grupos de trabajo"
          />
          <StatusFilterSelect value={filter} onChange={setFilter} />
          <ViewModeToggle value={viewMode} onChange={setViewMode} />
        </div>
      </Card>

      <WorkGroupResults
        viewMode={viewMode}
        loading={loading}
        isEmpty={filtered.length === 0}
        emptyDescription={
          groups.length > 0
            ? "Ajusta la búsqueda o el filtro de estado."
            : canCreate
              ? "Crea el primer grupo de trabajo e invita evaluadores."
              : "Cuando existan grupos, aparecerán aquí."
        }
        table={
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <SortableHead
                  label="Grupo"
                  column="name"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                  directionLabels={WORK_GROUP_SORT_LABELS}
                />
                <SortableHead
                  label="Integrantes"
                  column="member_count"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                  directionLabels={WORK_GROUP_SORT_LABELS}
                  className="hidden sm:table-cell"
                />
                <SortableHead
                  label="Admin responsable"
                  column="created_by"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                  directionLabels={WORK_GROUP_SORT_LABELS}
                  className="hidden md:table-cell"
                />
                <SortableHead
                  label="Creado el"
                  column="created_at"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                  directionLabels={WORK_GROUP_SORT_LABELS}
                  className="hidden md:table-cell"
                />
                <TableHead className="text-right">Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((group) => (
                <TableRow
                  key={group.id}
                  className={workGroupRowClass(group)}
                  onClick={() => openGroup(group.id)}
                >
                  <TableCell>
                    <WorkGroupNameCell
                      group={group}
                      avatar={initialsFromName(group.name)}
                      avatarClassName="rounded-full text-xs font-semibold"
                    />
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden text-sm sm:table-cell">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" />
                      {group.member_count}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden text-sm md:table-cell">
                    {(group.managers ?? []).length === 0 ? (
                      "—"
                    ) : (
                      <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5">
                        <ManagerLinks group={group} onOpen={openCreatedBy} />
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden text-sm whitespace-nowrap md:table-cell">
                    {formatDate(group.created_at)}
                  </TableCell>
                  <TableCell
                    className="text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex justify-end">
                      <ActiveStatusControl
                        status={workGroupStatus(group)}
                        label={group.name}
                        editable={canEditStatus}
                        disabled={updatingId === group.id}
                        onChange={(next) => onStatusChange?.(group, next)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        }
        cards={filtered.map((group) => {
          const managerCount = (group.managers ?? []).length;
          return (
            <WorkGroupGridCard
              key={group.id}
              group={group}
              onOpen={() => openGroup(group.id)}
              meta={
                <>
                  <p className="text-muted-foreground text-xs">
                    {managerCount === 0 ? (
                      <>Admin responsable: —</>
                    ) : (
                      <>
                        {managerCount === 1
                          ? "Admin responsable: "
                          : "Admins responsables: "}
                        <ManagerLinks group={group} onOpen={openCreatedBy} />
                      </>
                    )}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Creado el: {formatDate(group.created_at)}
                  </p>
                </>
              }
            />
          );
        })}
      />

      <UserProfileSheet
        user={selectedUser}
        open={selectedUser !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedUser(null);
        }}
        editor={editor}
        canEditPermissions={canEditPermissions}
        canEditProfile={canEditProfile}
        onOpenCreatedBy={openCreatedBy}
        onUserUpdated={(updated) => setSelectedUser(updated)}
      />
    </div>
  );
}
