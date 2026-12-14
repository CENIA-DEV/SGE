"use client";

import { Network, UserCheck, UserMinus, Users } from "lucide-react";
import type { WorkGroup } from "@/lib/api";
import { formatDate } from "@/lib/session";
import {
  DirectoryStatCard,
  SortableHead,
  StatusFilterSelect,
  ViewModeToggle,
} from "@/components/directory";
import { StatusBadge } from "@/components/status-badge";
import { WorkGroupGridCard } from "@/components/work-group-grid-card";
import {
  useWorkGroupList,
  WORK_GROUP_SORT_LABELS,
  WorkGroupNameCell,
  WorkGroupResults,
  workGroupRowClass,
  workGroupStatus,
} from "@/components/work-groups-list";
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

export function MyWorkGroupsBrowser({
  groups,
  loading,
  onOpenGroup,
}: {
  groups: WorkGroup[];
  loading: boolean;
  onOpenGroup: (groupId: string) => void;
}) {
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
  } = useWorkGroupList(groups, { initialSort: "name", initialDir: "asc" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Grupo de trabajo
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Abre un grupo para ver sus integrantes.
        </p>
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <DirectoryStatCard
          label="Mis grupos"
          value={groups.length}
          hint="Grupos a los que perteneces"
          icon={Network}
        />
        <DirectoryStatCard
          label="Activos"
          value={activeCount}
          hint="Disponibles para colaborar"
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
            placeholder="Buscar grupo por nombre o descripción…"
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
          groups.length === 0
            ? "Cuando te agreguen a un grupo, aparecerá aquí."
            : "Ajusta la búsqueda o el filtro de estado."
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
                  label="Desde"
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
                  onClick={() => onOpenGroup(group.id)}
                >
                  <TableCell>
                    <WorkGroupNameCell
                      group={group}
                      avatar={<Network className="h-4 w-4" />}
                      avatarClassName="rounded-lg"
                    />
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden text-sm sm:table-cell">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" />
                      {group.member_count}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden text-sm whitespace-nowrap md:table-cell">
                    {formatDate(group.created_at)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end">
                      <StatusBadge status={workGroupStatus(group)} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        }
        cards={filtered.map((group: WorkGroup) => (
          <WorkGroupGridCard
            key={group.id}
            group={group}
            onOpen={() => onOpenGroup(group.id)}
          />
        ))}
      />
    </div>
  );
}
