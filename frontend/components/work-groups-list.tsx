"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { WorkGroup } from "@/lib/api";
import {
  compareText,
  dateMs,
  type SortDir,
  type StatusFilter,
  type ViewMode,
} from "@/components/directory";
import { EmptyResults } from "@/components/empty-results";
import { Card } from "@/components/ui/card";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

// Shared by the admin directory (WorkGroupsDirectory) and the evaluator's own
// list (MyWorkGroupsBrowser): same filtering, sorting and result states, with
// each screen supplying its own columns and actions.

export type WorkGroupSortKey =
  "name" | "member_count" | "created_at" | "created_by";

export const WORK_GROUP_SORT_LABELS: Record<
  WorkGroupSortKey,
  Record<SortDir, string>
> = {
  name: { asc: "A–Z", desc: "Z–A" },
  member_count: { asc: "Menos integrantes", desc: "Más integrantes" },
  created_by: { asc: "A–Z", desc: "Z–A" },
  created_at: { asc: "Más antiguos", desc: "Más recientes" },
};

export function workGroupStatus(group: WorkGroup): "Activo" | "Inactivo" {
  return group.is_active ? "Activo" : "Inactivo";
}

function managerNames(group: WorkGroup): string {
  return (group.managers ?? []).map((m) => m.name).join(", ");
}

function compareGroups(
  a: WorkGroup,
  b: WorkGroup,
  key: WorkGroupSortKey,
  dir: SortDir,
): number {
  let diff = 0;
  if (key === "created_at") {
    diff = dateMs(a.created_at) - dateMs(b.created_at);
  } else if (key === "member_count") {
    diff = a.member_count - b.member_count;
  } else if (key === "created_by") {
    diff = compareText(managerNames(a), managerNames(b));
  } else {
    diff = compareText(a.name, b.name);
  }
  if (diff === 0 && key !== "name") {
    diff = compareText(a.name, b.name);
  }
  return dir === "asc" ? diff : -diff;
}

function matchesGroup(group: WorkGroup, q: string, searchManagers: boolean) {
  if (!q) return true;
  if (group.name.toLowerCase().includes(q)) return true;
  if ((group.description ?? "").toLowerCase().includes(q)) return true;
  return (
    searchManagers &&
    (group.managers ?? []).some(
      (manager) =>
        manager.name.toLowerCase().includes(q) ||
        manager.email.toLowerCase().includes(q),
    )
  );
}

/** Search, status filter, sort and view mode for a list of work groups. */
export function useWorkGroupList(
  groups: WorkGroup[],
  {
    initialSort,
    initialDir,
    searchManagers = false,
  }: {
    initialSort: WorkGroupSortKey;
    initialDir: SortDir;
    searchManagers?: boolean;
  },
) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("Activo");
  const [sortKey, setSortKey] = useState<WorkGroupSortKey>(initialSort);
  const [sortDir, setSortDir] = useState<SortDir>(initialDir);
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  const activeCount = useMemo(
    () => groups.filter((g) => g.is_active).length,
    [groups],
  );

  const onSort = (column: WorkGroupSortKey) => {
    if (sortKey === column) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(column);
    setSortDir(
      column === "created_at" || column === "member_count" ? "desc" : "asc",
    );
  };

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const next = groups.filter(
      (g) =>
        matchesGroup(g, q, searchManagers) &&
        (filter === "todos" || workGroupStatus(g) === filter),
    );
    next.sort((a, b) => compareGroups(a, b, sortKey, sortDir));
    return next;
  }, [groups, query, filter, sortKey, sortDir, searchManagers]);

  return {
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
    inactiveCount: groups.length - activeCount,
  };
}

/** Table cell with the group's avatar, name and description. */
export function WorkGroupNameCell({
  group,
  avatar,
  avatarClassName,
}: {
  group: WorkGroup;
  avatar: ReactNode;
  avatarClassName?: string;
}) {
  const inactive = !group.is_active;
  return (
    <div className={cn("flex items-center gap-3", inactive && "opacity-70")}>
      <div
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center",
          avatarClassName,
          inactive
            ? "bg-muted text-muted-foreground"
            : "bg-primary/10 text-primary",
        )}
      >
        {avatar}
      </div>
      <div className="min-w-0">
        <p
          className={cn(
            "truncate text-sm font-medium",
            inactive ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {group.name}
        </p>
        {group.description ? (
          <p className="text-muted-foreground line-clamp-1 text-xs">
            {group.description}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Row styling for a clickable work group row, dimmed when inactive. */
export function workGroupRowClass(group: WorkGroup) {
  return cn(
    "cursor-pointer",
    group.is_active
      ? "hover:bg-accent/50"
      : "bg-muted/40 text-muted-foreground hover:bg-muted/55",
  );
}

function LoadingGroups() {
  return (
    <div className="text-muted-foreground p-6 text-center text-sm">
      Cargando grupos…
    </div>
  );
}

/**
 * The results area: the table or the card grid, plus the loading and empty
 * states, which both views render the same way.
 */
export function WorkGroupResults({
  viewMode,
  loading,
  isEmpty,
  emptyDescription,
  table,
  cards,
}: {
  viewMode: ViewMode;
  loading: boolean;
  isEmpty: boolean;
  emptyDescription: string;
  table: ReactNode;
  cards: ReactNode;
}) {
  if (viewMode === "table") {
    return (
      <TooltipProvider delay={400}>
        <Card className="border-border bg-card overflow-hidden p-0 shadow-none">
          {table}
          {!loading && isEmpty ? (
            <EmptyResults description={emptyDescription} />
          ) : null}
          {loading ? <LoadingGroups /> : null}
        </Card>
      </TooltipProvider>
    );
  }

  if (loading) return <LoadingGroups />;

  if (isEmpty) {
    return (
      <Card className="border-border bg-card p-0 shadow-none">
        <EmptyResults description={emptyDescription} />
      </Card>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {cards}
    </div>
  );
}
