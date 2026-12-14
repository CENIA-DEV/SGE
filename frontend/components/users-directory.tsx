"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { UserCheck, UserMinus, Users, type LucideIcon } from "lucide-react";
import type { CurrentUser, PlatformUser } from "@/lib/api";
import { adminGetUser } from "@/lib/api";
import {
  AdminTypeFilterSelect,
  DirectoryStatCard,
  SortableHead,
  StatusFilterSelect,
  ViewModeToggle,
  type AdminTypeFilter,
  type SortDir,
  type StatusFilter,
  type ViewMode,
} from "@/components/directory";
import { UserProfileSheet } from "@/components/user-profile-sheet";
import { EmptyResults } from "@/components/empty-results";
import { SearchField } from "@/components/ui/search-field";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  compareUsers,
  SORT_DIRECTION_LABEL,
  statusOf,
  type SortKey,
  type StatusValue,
} from "@/components/users/user-status";
import { UserGridCard, UserTableRow } from "@/components/users/user-list-items";

export { statusOf };
export type { StatusValue };

export function UsersDirectory({
  title,
  description,
  createLabel,
  createHref,
  createIcon,
  canCreate,
  canEditStatus,
  users,
  loading,
  emptyDescription,
  loadingLabel,
  singularLabel,
  pluralLabel,
  showPermissions = false,
  renderExtra,
  isStatusLocked,
  onStatusChange,
  updatingId,
  editor = null,
  canEditPermissions = false,
  canEditProfile = false,
  onUserUpdated,
}: {
  title: string;
  description: string;
  createLabel: string;
  createHref: string;
  createIcon: LucideIcon;
  canCreate: boolean;
  canEditStatus: boolean;
  users: PlatformUser[];
  loading: boolean;
  emptyDescription: string;
  loadingLabel: string;
  singularLabel: string;
  pluralLabel: string;
  showPermissions?: boolean;
  renderExtra?: (user: PlatformUser) => ReactNode;
  isStatusLocked?: (user: PlatformUser) => boolean;
  onStatusChange: (user: PlatformUser, next: StatusValue) => void;
  updatingId: string | null;
  editor?: CurrentUser | null;
  canEditPermissions?: boolean;
  canEditProfile?: boolean;
  onUserUpdated?: (user: PlatformUser) => void;
}) {
  const CreateIcon = createIcon;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("Activo");
  const [typeFilter, setTypeFilter] = useState<AdminTypeFilter>("todos");
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [selectedUser, setSelectedUser] = useState<PlatformUser | null>(null);
  const [openingCreatedBy, setOpeningCreatedBy] = useState(false);

  const openCreatedBy = async (createdById: string) => {
    if (openingCreatedBy) return;
    if (selectedUser?.id === createdById) return;

    const fromList = users.find((u) => u.id === createdById);
    if (fromList) {
      setSelectedUser(fromList);
      return;
    }

    setOpeningCreatedBy(true);
    const creator = await adminGetUser(createdById);
    setOpeningCreatedBy(false);

    if (!creator) {
      toast.error("No se pudo abrir el perfil de quien habilitó la cuenta.");
      return;
    }
    setSelectedUser(creator);
  };

  const activeCount = useMemo(
    () => users.filter((u) => u.is_active).length,
    [users],
  );
  const inactiveCount = users.length - activeCount;

  const onSort = (column: SortKey) => {
    if (sortKey === column) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(column);
    setSortDir(column === "created_at" ? "desc" : "asc");
  };

  const filtered = useMemo(() => {
    const next = users.filter((u) => {
      const q = query.toLowerCase();
      const matches =
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.institution ?? "").toLowerCase().includes(q) ||
        (showPermissions
          ? (u.managed_groups ?? []).some((group) =>
              group.name.toLowerCase().includes(q),
            )
          : (u.member_groups ?? []).some((group) =>
              group.name.toLowerCase().includes(q),
            ));
      const byStatus = filter === "todos" || statusOf(u) === filter;
      const byType =
        !showPermissions ||
        typeFilter === "todos" ||
        (typeFilter === "superadmin" ? u.is_superuser : !u.is_superuser);
      return matches && byStatus && byType;
    });

    next.sort((a, b) => compareUsers(a, b, sortKey, sortDir));
    return next;
  }, [users, query, filter, typeFilter, showPermissions, sortKey, sortDir]);

  // Keep sheet content in sync after status changes.
  const selected =
    selectedUser == null
      ? null
      : (users.find((u) => u.id === selectedUser.id) ?? selectedUser);

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">
            {title}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">{description}</p>
        </div>
        {canCreate && (
          <Link href={createHref} className={cn(buttonVariants(), "gap-2")}>
            <CreateIcon className="h-4 w-4" />
            {createLabel}
          </Link>
        )}
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <DirectoryStatCard
          label={`Total ${pluralLabel}`}
          value={users.length}
          hint="Registrados en la plataforma"
          icon={Users}
        />
        <DirectoryStatCard
          label="Activos"
          value={activeCount}
          hint="Con acceso habilitado"
          icon={UserCheck}
        />
        <DirectoryStatCard
          label="Inactivos"
          value={inactiveCount}
          hint="Sin acceso a la plataforma"
          icon={UserMinus}
        />
      </section>

      <Card className="border-border bg-card gob-elevation-1 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <SearchField
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, correo, institución o grupo…"
            className="min-w-[240px] flex-1"
            aria-label={`Buscar ${pluralLabel}`}
          />
          <StatusFilterSelect value={filter} onChange={setFilter} />
          {showPermissions ? (
            <AdminTypeFilterSelect
              value={typeFilter}
              onChange={setTypeFilter}
            />
          ) : null}
          <ViewModeToggle value={viewMode} onChange={setViewMode} />
        </div>
      </Card>

      {viewMode === "table" ? (
        <TooltipProvider delay={400}>
          <Card className="border-border bg-card overflow-hidden p-0 shadow-none">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <SortableHead
                    label={singularLabel}
                    column="name"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={onSort}
                    directionLabels={SORT_DIRECTION_LABEL}
                  />
                  <SortableHead
                    label="Institución"
                    column="institution"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={onSort}
                    directionLabels={SORT_DIRECTION_LABEL}
                  />
                  <TableHead>{showPermissions ? "Tipo" : "RUT"}</TableHead>
                  <TableHead className="hidden lg:table-cell">
                    Grupo de trabajo
                  </TableHead>
                  <SortableHead
                    label="Habilitado por"
                    column="created_by"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={onSort}
                    directionLabels={SORT_DIRECTION_LABEL}
                  />
                  <SortableHead
                    label="Creado el"
                    column="created_at"
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={onSort}
                    directionLabels={SORT_DIRECTION_LABEL}
                  />
                  <TableHead className="text-right">Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((u) => (
                  <UserTableRow
                    key={u.id}
                    u={u}
                    showPermissions={showPermissions}
                    canEditStatus={canEditStatus}
                    isStatusLocked={isStatusLocked}
                    renderExtra={renderExtra}
                    updatingId={updatingId}
                    onStatusChange={onStatusChange}
                    setSelectedUser={setSelectedUser}
                    openCreatedBy={openCreatedBy}
                  />
                ))}
              </TableBody>
            </Table>

            {!loading && filtered.length === 0 && (
              <EmptyResults description={emptyDescription} />
            )}
            {loading && (
              <div className="text-muted-foreground p-6 text-center text-sm">
                {loadingLabel}
              </div>
            )}
          </Card>
        </TooltipProvider>
      ) : (
        <div>
          {loading ? (
            <div className="text-muted-foreground p-6 text-center text-sm">
              {loadingLabel}
            </div>
          ) : filtered.length === 0 ? (
            <Card className="border-border bg-card p-0 shadow-none">
              <EmptyResults description={emptyDescription} />
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((u) => (
                <UserGridCard
                  key={u.id}
                  u={u}
                  showPermissions={showPermissions}
                  canEditStatus={canEditStatus}
                  isStatusLocked={isStatusLocked}
                  renderExtra={renderExtra}
                  updatingId={updatingId}
                  onStatusChange={onStatusChange}
                  setSelectedUser={setSelectedUser}
                  openCreatedBy={openCreatedBy}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <UserProfileSheet
        user={selected}
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedUser(null);
        }}
        editor={editor}
        canEditPermissions={canEditPermissions}
        canEditProfile={canEditProfile}
        onOpenCreatedBy={openCreatedBy}
        onUserUpdated={(updated) => {
          setSelectedUser(updated);
          onUserUpdated?.(updated);
        }}
      />
    </div>
  );
}
