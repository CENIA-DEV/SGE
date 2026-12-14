"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FolderKanban, Plus } from "lucide-react";
import {
  getMe,
  getUserProfile,
  type CurrentUser,
  type EvaluationProcess,
  type PlatformUser,
} from "@/lib/api";
import {
  DirectoryStatCard,
  ViewModeToggle,
  type SortDir,
  type ViewMode,
} from "@/components/directory";
import {
  ProcessCreatedSortSelect,
  ProcessStatusFilterSelect,
  type ProcessCreatedSort,
  type ProcessStatusFilter,
} from "@/components/process-filters";
import { useEvaluationRun } from "@/components/evaluation-run-provider";
import { EmptyResults } from "@/components/empty-results";
import { UserProfileSheet } from "@/components/user-profile-sheet";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SearchField } from "@/components/ui/search-field";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  compareProcesses,
  groupProcessesByWorkGroup,
  type SortKey,
} from "@/components/processes-directory-helpers";
import {
  ProcessCardGrid,
  ProcessesTableView,
  SectionHeading,
} from "@/components/processes-directory-views";

export function ProcessesDirectory({
  processes,
  loading,
  variant = "me",
  title = "Procesos de evaluación",
  description = "Tu biblioteca personal de procesos de evaluación.",
  canCreate = false,
  createHref = "/procesos/nuevo",
  createLabel = "Nuevo proceso",
  detailHref = (id: string) => `/procesos/${id}`,
  compact = false,
  emptyTitle = "No se han encontrado procesos",
  emptyDescription = "Ajusta los filtros o crea un nuevo proceso de evaluación.",
}: {
  processes: EvaluationProcess[];
  loading: boolean;
  variant?: "me" | "admin";
  title?: string;
  description?: string;
  canCreate?: boolean;
  createHref?: string;
  createLabel?: string;
  detailHref?: (id: string) => string;
  /** Hide page title/stats (e.g. work-group member processes tab). */
  compact?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const router = useRouter();
  const { run } = useEvaluationRun();
  const evaluatingProcessId = run?.kind === "evaluation" ? run.processId : null;
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<ProcessStatusFilter>("todos");
  const [createdSort, setCreatedSort] = useState<ProcessCreatedSort>("recent");
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [me, setMe] = useState<CurrentUser | null>(null);
  const [selectedUser, setSelectedUser] = useState<PlatformUser | null>(null);
  const [openingCreatedBy, setOpeningCreatedBy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getMe().then((user) => {
      if (!cancelled) setMe(user);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const canEditPermissions = Boolean(me?.is_superuser || me?.can_create_admins);
  const canEditProfile = Boolean(
    me?.is_superuser || me?.can_edit_evaluator_profiles,
  );

  const openCreatedBy = async (createdById: string) => {
    if (openingCreatedBy) return;
    if (selectedUser?.id === createdById) return;

    setOpeningCreatedBy(true);
    const creator = await getUserProfile(createdById);
    setOpeningCreatedBy(false);

    if (!creator) {
      toast.error("No se pudo abrir el perfil de quien creó el proceso.");
      return;
    }
    setSelectedUser(creator);
  };

  const onCreatedSort = (value: ProcessCreatedSort) => {
    setCreatedSort(value);
    setSortKey("created_at");
    setSortDir(value === "recent" ? "desc" : "asc");
  };

  const inEvaluation = useMemo(
    () =>
      processes.filter(
        (p) => p.status === "in_evaluation" || p.status === "eval_ready",
      ).length,
    [processes],
  );

  const onSort = (column: SortKey) => {
    if (sortKey === column) {
      setSortDir((d) => {
        const next = d === "asc" ? "desc" : "asc";
        if (column === "created_at") {
          setCreatedSort(next === "desc" ? "recent" : "oldest");
        }
        return next;
      });
      return;
    }
    setSortKey(column);
    const nextDir = column === "created_at" ? "desc" : "asc";
    setSortDir(nextDir);
    if (column === "created_at") {
      setCreatedSort(nextDir === "desc" ? "recent" : "oldest");
    }
  };

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    const next = processes.filter((p) => {
      const matches =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        (p.created_by_name ?? "").toLowerCase().includes(q) ||
        (p.required_profile ?? "").toLowerCase().includes(q) ||
        (p.work_groups ?? []).some((group) =>
          group.name.toLowerCase().includes(q),
        );

      const byStatus = statusFilter === "todos" || p.status === statusFilter;
      return matches && byStatus;
    });
    next.sort((a, b) => compareProcesses(a, b, sortKey, sortDir));
    return next;
  }, [processes, query, statusFilter, sortKey, sortDir]);

  const groupSections = useMemo(() => {
    if (variant !== "admin" || !me?.is_superuser) return null;

    return groupProcessesByWorkGroup(filtered);
  }, [filtered, me?.is_superuser, variant]);

  const openProcess = (id: string) => {
    router.push(detailHref(id));
  };

  return (
    <div className={cn("space-y-6", !compact && "page-enter")}>
      {!compact ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-foreground text-2xl font-semibold tracking-tight">
                {title}
              </h1>
              <p className="text-muted-foreground mt-1 text-sm">
                {description}
              </p>
            </div>
            {canCreate ? (
              <Link href={createHref} className={cn(buttonVariants(), "gap-2")}>
                <Plus className="h-4 w-4" />
                {createLabel}
              </Link>
            ) : null}
          </div>

          <section className="grid grid-cols-2 gap-3">
            <DirectoryStatCard
              label="Procesos"
              value={processes.length}
              hint={
                variant === "admin"
                  ? "En el alcance de tu supervisión"
                  : "En tu biblioteca"
              }
              icon={FolderKanban}
            />
            <DirectoryStatCard
              label="En evaluación"
              value={inEvaluation}
              hint="Listos o en curso"
              icon={FolderKanban}
            />
          </section>
        </>
      ) : null}

      <Card className="border-border bg-card gob-elevation-1 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <SearchField
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, código, creador o grupo…"
            className="min-w-[240px] flex-1"
            aria-label="Buscar procesos"
          />
          <ProcessStatusFilterSelect
            value={statusFilter}
            onChange={setStatusFilter}
          />
          <ProcessCreatedSortSelect
            value={createdSort}
            onChange={onCreatedSort}
          />
          <ViewModeToggle value={viewMode} onChange={setViewMode} />
        </div>
      </Card>

      {loading ? (
        <p className="text-muted-foreground text-sm">Cargando…</p>
      ) : filtered.length === 0 ? (
        <div className="border-border bg-card rounded-lg border">
          <EmptyResults title={emptyTitle} description={emptyDescription} />
        </div>
      ) : viewMode === "grid" ? (
        groupSections ? (
          <div className="space-y-8">
            {groupSections.map((section) => (
              <section key={section.id} className="space-y-4">
                <SectionHeading
                  title={section.title}
                  count={section.processes.length}
                />
                {section.processes.length > 0 ? (
                  <ProcessCardGrid
                    processes={section.processes}
                    detailHref={detailHref}
                    evaluatingProcessId={evaluatingProcessId}
                  />
                ) : (
                  <p className="text-muted-foreground text-sm">
                    No hay procesos en este grupo con estos filtros.
                  </p>
                )}
              </section>
            ))}
          </div>
        ) : (
          <ProcessCardGrid
            processes={filtered}
            detailHref={detailHref}
            evaluatingProcessId={evaluatingProcessId}
          />
        )
      ) : (
        <ProcessesTableView
          filtered={filtered}
          groupSections={groupSections}
          variant={variant}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={onSort}
          evaluatingProcessId={evaluatingProcessId}
          openProcess={openProcess}
          openCreatedBy={openCreatedBy}
          me={me}
        />
      )}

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
