"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ClipboardList, FolderKanban, Plus, Users } from "lucide-react";
import { listMyEvaluationProcesses, type EvaluationProcess } from "@/lib/api";
import { EmptyResults } from "@/components/empty-results";
import { EvaluatorProcessCard } from "@/components/evaluator-process-card";
import { SearchField } from "@/components/ui/search-field";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useEvaluationRun } from "@/components/evaluation-run-provider";
import {
  GenerateGuidelineDialog,
  type GenerateGuidelineInput,
} from "@/components/generate-guideline-dialog";

export default function EvaluatorPanelPage() {
  const { startGuideline } = useEvaluationRun();
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"date" | "oldest" | "applicants">(
    "date",
  );
  const [processes, setProcesses] = useState<EvaluationProcess[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    listMyEvaluationProcesses()
      .then((rows) => {
        if (!cancelled) setProcesses(rows);
      })
      .catch(() => {
        if (!cancelled) {
          setProcesses([]);
          toast.error("No se pudieron cargar tus procesos.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Panel: every process of your own except archived ones (completed included).
  const visible = useMemo(
    () => processes.filter((p) => p.status !== "archived"),
    [processes],
  );

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    let out = visible.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        (p.required_profile ?? "").toLowerCase().includes(q) ||
        (p.created_by_name ?? "").toLowerCase().includes(q),
    );
    out = [...out].sort((a, b) => {
      if (sortBy === "applicants") {
        return b.applicant_count - a.applicant_count;
      }
      if (sortBy === "oldest") {
        return a.created_at.localeCompare(b.created_at);
      }
      return b.created_at.localeCompare(a.created_at);
    });
    return out;
  }, [query, sortBy, visible]);

  const stats = [
    {
      label: "Procesos creados",
      value: visible.length,
      hint: "En tu panel",
      icon: FolderKanban,
    },
    {
      label: "Postulantes totales",
      value: visible
        .reduce((s, p) => s + p.applicant_count, 0)
        .toLocaleString("es-CL"),
      hint: "En tus procesos",
      icon: Users,
    },
  ];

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
              Bienvenida
            </p>
            <h1 className="text-foreground mt-1 text-[length:var(--gob-heading-s)] font-medium tracking-tight sm:text-[length:var(--gob-heading-m)]">
              Panel del evaluador
            </h1>
            <p className="text-muted-foreground mt-2 text-[length:var(--gob-body-s)] leading-[1.5]">
              Revisa tus procesos, crea nuevas evaluaciones y construye pautas
              para avanzar en la selección curricular.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 py-1">
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              onClick={() => setGenerateDialogOpen(true)}
            >
              <ClipboardList className="h-4 w-4" />
              Crear pauta
            </Button>
            <Link
              href="/procesos/nuevo"
              className={cn(buttonVariants(), "gap-2")}
            >
              <Plus className="h-4 w-4" />
              Crear proceso
            </Link>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Card
              key={s.label}
              className="border-border bg-card gob-elevation-1 relative overflow-hidden px-5 py-4"
            >
              <div className="bg-primary absolute inset-y-0 left-0 w-1" />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-muted-foreground text-xs">{s.label}</p>
                  <p className="text-foreground mt-1 text-3xl font-semibold tracking-tight">
                    {s.value}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">{s.hint}</p>
                </div>
                <div className="bg-primary/10 text-primary flex h-10 w-10 items-center justify-center rounded-md">
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </Card>
          );
        })}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-foreground text-lg font-semibold">
              Tus procesos
            </h2>
            <p className="text-muted-foreground mt-0.5 text-sm">
              Incluye borradores y evaluaciones finalizadas. Accede a cada uno
              para revisar postulantes o resultados.
            </p>
          </div>
          <Link href="/procesos" className="gob-link-primary text-sm">
            Ver biblioteca
          </Link>
        </div>

        <Card className="border-border bg-card gob-elevation-1 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <SearchField
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por cargo, código o descripción…"
              className="min-w-[240px] flex-1"
              aria-label="Buscar procesos"
            />
            <Select
              value={sortBy}
              onValueChange={(v) => {
                if (v === "date" || v === "oldest" || v === "applicants") {
                  setSortBy(v);
                }
              }}
              items={{
                date: "Más recientes",
                oldest: "Más antiguos",
                applicants: "Más postulantes",
              }}
            >
              <SelectTrigger
                size="lg"
                className="border-input bg-card box-border w-44 rounded-[var(--gob-radius-m)]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false} align="end">
                <SelectItem value="date">Más recientes</SelectItem>
                <SelectItem value="oldest">Más antiguos</SelectItem>
                <SelectItem value="applicants">Más postulantes</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </Card>

        {loading ? (
          <p className="text-muted-foreground text-sm">Cargando…</p>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((p) => (
                <EvaluatorProcessCard
                  key={p.id}
                  href={`/procesos/${p.id}`}
                  code={p.code}
                  title={p.name}
                  description={p.required_profile}
                  status={p.status}
                  createdAt={p.created_at}
                  applicantCount={p.applicant_count}
                />
              ))}
            </div>

            {filtered.length === 0 ? (
              <div className="border-border bg-card rounded-lg border">
                <EmptyResults
                  title={
                    query.trim() ? "Sin resultados" : "Aún no hay procesos"
                  }
                  description={
                    query.trim()
                      ? "Prueba con otro término de búsqueda."
                      : "Crea un proceso para verlo aquí en tu panel."
                  }
                />
              </div>
            ) : null}
          </>
        )}
      </section>

      <GenerateGuidelineDialog
        open={generateDialogOpen}
        onOpenChange={setGenerateDialogOpen}
        onConfirm={(input: GenerateGuidelineInput) => {
          void startGuideline({
            name: "Nueva pauta",
            staffCategory: input.staffCategory,
            jobDescription:
              "Cargo genérico, sin un proceso de evaluación asociado todavía.",
            basePath: "/pautas",
          });
        }}
      />
    </div>
  );
}
