"use client";

import { useState } from "react";
import { CircleCheck, CircleMinus, Lightbulb, Loader2 } from "lucide-react";
import {
  getApplicantExplanation,
  type ApplicantExplanation,
  type EvaluationProcess,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

/**
 * Opens a side panel explaining why an applicant got their place in the
 * engine ranking. The explanation is only requested on the first open.
 */
export function ExplainApplicantButton({
  process,
  cvId,
  fullName,
}: {
  process: EvaluationProcess;
  cvId: number;
  fullName: string;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [explanation, setExplanation] = useState<ApplicantExplanation | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    const result = await getApplicantExplanation(process, cvId);
    setLoading(false);
    if (result.ok && result.explanation) setExplanation(result.explanation);
    else setError(result.error ?? "No se pudo obtener la explicación.");
  }

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next && !explanation && !loading) void load();
  }

  return (
    <>
      <Button
        type="button"
        variant="default"
        size="sm"
        className="gap-1.5 whitespace-nowrap"
        aria-label={`Ver explicación del ranking de ${fullName}`}
        title="Ver explicación"
        onClick={() => onOpenChange(true)}
      >
        <Lightbulb className="h-3.5 w-3.5" />
        {/* Icon-only below xl so the results table fits without scrolling. */}
        <span className="hidden xl:inline">Explicación</span>
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-lg"
        >
          <SheetHeader>
            <SheetTitle>{fullName}</SheetTitle>
            <SheetDescription>
              {explanation
                ? `Posición ${explanation.rank} de ${explanation.applicant_count} en el ranking del motor de evaluación.`
                : "Por qué quedó en esta posición del ranking."}
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-6 px-4 pb-6">
            {loading ? (
              <p className="text-muted-foreground flex items-center gap-2 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" />
                Generando explicación… puede tardar unos segundos.
              </p>
            ) : error ? (
              <div className="space-y-3">
                <p className="text-error text-sm">{error}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={load}
                >
                  Reintentar
                </Button>
              </div>
            ) : explanation ? (
              <>
                <section>
                  <h3 className="text-foreground mb-1.5 text-sm font-semibold">
                    Resumen
                  </h3>
                  <p className="text-foreground text-sm leading-relaxed">
                    {explanation.narrative.summary}
                  </p>
                </section>
                <NarrativeList
                  title="Fortalezas"
                  items={explanation.narrative.strengths}
                  icon={
                    <CircleCheck className="text-success h-4 w-4 shrink-0" />
                  }
                />
                <NarrativeList
                  title="Brechas"
                  items={explanation.narrative.gaps}
                  icon={
                    <CircleMinus className="text-warning h-4 w-4 shrink-0" />
                  }
                />
                <p className="text-muted-foreground text-xs">
                  Explicación generada con IA a partir de los puntajes y el CV
                  del postulante. Úsala como apoyo, no como veredicto.
                </p>
              </>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function NarrativeList({
  title,
  items,
  icon,
}: {
  title: string;
  items: string[];
  icon: React.ReactNode;
}) {
  return (
    <section>
      <h3 className="text-foreground mb-1.5 text-sm font-semibold">{title}</h3>
      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">Sin observaciones.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item, index) => (
            <li key={index} className="text-foreground flex gap-2 text-sm">
              <span className="mt-0.5">{icon}</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
