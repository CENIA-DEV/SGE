"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ChartColumn,
  ClipboardList,
  FolderKanban,
  UserPlus,
  Users,
} from "lucide-react";
import {
  adminListEvaluationProcesses,
  adminListUsers,
  listGuidelines,
  type EvaluationProcess,
  type Guideline,
  type PlatformUser,
} from "@/lib/api";
import { formatDate, initialsFromName } from "@/lib/session";
import { statusOf } from "@/components/users-directory";
import { useEvaluationRun } from "@/components/evaluation-run-provider";
import { StatusBadge } from "@/components/status-badge";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function AdminPanelPage() {
  const { run } = useEvaluationRun();
  const evaluatingProcessId = run?.kind === "evaluation" ? run.processId : null;
  const [evaluators, setEvaluators] = useState<PlatformUser[]>([]);
  const [processes, setProcesses] = useState<EvaluationProcess[]>([]);
  const [evaluatorsLoading, setEvaluatorsLoading] = useState(true);
  const [processesLoading, setProcessesLoading] = useState(true);
  const [guidelines, setGuidelines] = useState<Guideline[]>([]);
  const [guidelinesLoading, setGuidelinesLoading] = useState(true);

  useEffect(() => {
    let active = true;
    adminListUsers("evaluador")
      .then((data) => {
        if (active) setEvaluators(data);
      })
      .finally(() => {
        if (active) setEvaluatorsLoading(false);
      });
    adminListEvaluationProcesses()
      .then((data) => {
        if (active) setProcesses(data);
      })
      .finally(() => {
        if (active) setProcessesLoading(false);
      });
    listGuidelines()
      .then((data) => {
        if (active) setGuidelines(data);
      })
      .finally(() => {
        if (active) setGuidelinesLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeEvaluators = evaluators.filter((e) => e.is_active).length;
  const activeProcesses = useMemo(
    () =>
      processes.filter(
        (p) => p.status !== "completed" && p.status !== "archived",
      ),
    [processes],
  );

  const stats = useMemo(
    () => [
      {
        label: "Evaluadores",
        value: evaluatorsLoading ? "…" : evaluators.length,
        hint: evaluatorsLoading ? "Cargando…" : `${activeEvaluators} activos`,
        icon: Users,
        href: "/admin/evaluadores",
      },
      {
        label: "Procesos creados",
        value: processesLoading ? "…" : processes.length,
        hint: "Todos los estados",
        icon: FolderKanban,
        href: "/admin/procesos",
      },
      {
        label: "Postulantes totales",
        value: processesLoading
          ? "…"
          : activeProcesses
              .reduce((s, p) => s + p.applicant_count, 0)
              .toLocaleString("es-CL"),
        hint: "En procesos vigentes",
        icon: ChartColumn,
        href: "/admin/procesos",
      },
      {
        label: "Pautas creadas",
        value: guidelinesLoading ? "…" : guidelines.length,
        hint: "A las que tienes acceso",
        icon: ClipboardList,
        href: "/admin/pautas",
      },
    ],
    [
      evaluators.length,
      activeEvaluators,
      processes.length,
      activeProcesses,
      guidelines.length,
      evaluatorsLoading,
      processesLoading,
      guidelinesLoading,
    ],
  );

  return (
    <div className="page-enter space-y-8">
      <section className="border-border bg-card gob-elevation-2 relative overflow-visible rounded-xl border px-6 py-7 sm:px-8">
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
          aria-hidden
        >
          <div className="bg-primary/5 absolute -top-20 -right-16 h-56 w-56 rounded-full" />
          <div className="bg-institutional-red/5 absolute -bottom-24 -left-10 h-48 w-48 rounded-full" />
        </div>

        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-primary text-xs font-medium tracking-wider uppercase">
              Administración
            </p>
            <h1 className="text-foreground mt-1 text-[length:var(--gob-heading-s)] font-medium tracking-tight sm:text-[length:var(--gob-heading-m)]">
              Panel de administración
            </h1>
            <p className="text-muted-foreground mt-2 text-[length:var(--gob-body-s)] leading-[1.5]">
              Gestiona a tus evaluadores, supervisa los procesos y resultados, y
              administra las pautas de evaluación del servicio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 py-1">
            <Link
              href="/admin/pautas"
              className={cn(buttonVariants({ variant: "outline" }), "gap-2")}
            >
              <ClipboardList className="h-4 w-4" />
              Ver pautas
            </Link>
            <Link
              href="/admin/evaluadores/nuevo"
              className={cn(buttonVariants(), "gap-2")}
            >
              <UserPlus className="h-4 w-4" />
              Agregar evaluador
            </Link>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Link key={s.label} href={s.href} className="group">
              <Card className="border-border bg-card gob-elevation-1 gob-card-lift gob-card-lift-hover hover:border-primary/40 relative h-full overflow-hidden px-5 py-4">
                <div className="bg-primary absolute inset-y-0 left-0 w-1" />
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-muted-foreground text-xs">{s.label}</p>
                    <p className="text-foreground mt-1 text-3xl font-semibold tracking-tight">
                      {s.value}
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {s.hint}
                    </p>
                  </div>
                  <div className="bg-primary/10 text-primary flex h-10 w-10 items-center justify-center rounded-md">
                    <Icon className="h-5 w-5" />
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <Card className="border-border bg-card gob-elevation-1 p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-foreground text-lg font-semibold">
                Evaluadores recientes
              </h2>
              <p className="text-muted-foreground mt-0.5 text-sm">
                Últimos evaluadores del equipo.
              </p>
            </div>
            <Link
              href="/admin/evaluadores"
              className="gob-link-primary text-sm font-medium"
            >
              Ver todos
            </Link>
          </div>
          {evaluatorsLoading ? (
            <p className="text-muted-foreground py-6 text-sm">
              Cargando evaluadores…
            </p>
          ) : evaluators.length === 0 ? (
            <p className="text-muted-foreground py-6 text-sm">
              Aún no hay evaluadores registrados.
            </p>
          ) : (
            <ul className="divide-border divide-y">
              {evaluators.slice(0, 5).map((e) => (
                <li key={e.id} className="flex items-center gap-3 py-3">
                  <div className="bg-primary/10 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                    {initialsFromName(e.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground truncate text-sm font-medium">
                      {e.name}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {[e.position, e.institution]
                        .filter(Boolean)
                        .join(" · ") || e.email}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      Creado el: {formatDate(e.created_at)}
                    </p>
                  </div>
                  <StatusBadge status={statusOf(e)} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="border-border bg-card gob-elevation-1 p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-foreground text-lg font-semibold">
                Procesos en curso
              </h2>
              <p className="text-muted-foreground mt-0.5 text-sm">
                Estado general de las evaluaciones.
              </p>
            </div>
            <Link
              href="/admin/procesos"
              className="gob-link-primary text-sm font-medium"
            >
              Ver todos
            </Link>
          </div>
          {processesLoading ? (
            <p className="text-muted-foreground py-6 text-sm">
              Cargando procesos…
            </p>
          ) : activeProcesses.length === 0 ? (
            <p className="text-muted-foreground py-6 text-sm">
              Aún no hay procesos vigentes.
            </p>
          ) : (
            <ul className="divide-border divide-y">
              {activeProcesses.slice(0, 5).map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground truncate text-sm font-medium">
                      {p.name}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {p.code} · {p.applicant_count} postulantes
                    </p>
                  </div>
                  <StatusBadge
                    status={p.status}
                    evaluating={evaluatingProcessId === p.id}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </div>
  );
}
