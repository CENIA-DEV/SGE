"use client";

import { Plus, Trash2 } from "lucide-react";
import {
  factorMaxScore,
  formatPoints,
  SCORE_TOLERANCE,
  type GuidelineFactor,
} from "@/lib/guideline-draft";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  NameTextarea,
  ScoreInput,
} from "@/components/guideline-editor-parts/inputs";
import { SubfactorItem } from "@/components/guideline-editor-parts/subfactor-item";
import type {
  UpdateCriterion,
  UpdateFactor,
  UpdateSubfactor,
} from "@/components/guideline-editor-parts/factor-actions";

export function FactorItem({
  factor,
  factorIndex,
  factors,
  readOnly,
  openSubfactorIds,
  setFactors,
  setOpenSubfactorsFor,
  addSubfactor,
  updateFactor,
  updateSubfactor,
  updateCriterion,
}: {
  factor: GuidelineFactor;
  factorIndex: number;
  factors: GuidelineFactor[];
  readOnly: boolean;
  openSubfactorIds: string[];
  setFactors: (factors: GuidelineFactor[]) => void;
  setOpenSubfactorsFor: (factor: GuidelineFactor, value: string[]) => void;
  addSubfactor: (factor: GuidelineFactor) => void;
  updateFactor: UpdateFactor;
  updateSubfactor: UpdateSubfactor;
  updateCriterion: UpdateCriterion;
}) {
  const maxScore = factorMaxScore(factor);
  const minimumOverMax =
    factor.puntaje_minimo_aprobacion > maxScore + SCORE_TOLERANCE;

  return (
    <AccordionItem
      value={factor.id}
      className="border-border bg-card overflow-hidden rounded-xl border shadow-none"
    >
      <AccordionTrigger className="hover:bg-muted/40 px-6 py-4">
        <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
          <span className="text-foreground min-w-0 break-words">
            Factor {factorIndex + 1}: {factor.factor || "Sin nombre"}
          </span>
          <span className="text-primary shrink-0 text-xs font-medium">
            Máx. {formatPoints(maxScore)}
          </span>
        </div>
      </AccordionTrigger>
      <AccordionContent className="space-y-4 px-6 pb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor={`factor-${factor.id}`}>
              Factor {factorIndex + 1}
            </Label>
            <NameTextarea
              id={`factor-${factor.id}`}
              value={factor.factor}
              disabled={readOnly}
              onValueChange={(value) =>
                updateFactor(factor.id, { factor: value })
              }
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-destructive hover:bg-destructive/10 gap-1.5"
            disabled={readOnly}
            onClick={() =>
              setFactors(factors.filter((f) => f.id !== factor.id))
            }
          >
            <Trash2 className="h-3.5 w-3.5" />
            Quitar factor
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="border-border bg-surface space-y-1 rounded-lg border p-3">
            <p className="text-muted-foreground text-xs">
              Puntaje máximo del factor
            </p>
            <p className="text-foreground text-sm font-semibold">
              {formatPoints(maxScore)}
            </p>
            <p className="text-muted-foreground text-xs">
              Se calcula sumando el puntaje más alto de cada subfactor.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`factor-min-${factor.id}`}>
              Puntaje mínimo de aprobación
            </Label>
            <ScoreInput
              id={`factor-min-${factor.id}`}
              value={factor.puntaje_minimo_aprobacion}
              disabled={readOnly}
              onValueChange={(puntaje_minimo_aprobacion) =>
                updateFactor(factor.id, {
                  puntaje_minimo_aprobacion,
                })
              }
            />
            {minimumOverMax ? (
              <p className="text-destructive text-xs">
                Supera el puntaje máximo del factor.
              </p>
            ) : null}
          </div>
        </div>

        <Accordion
          multiple
          value={openSubfactorIds}
          onValueChange={(value) =>
            setOpenSubfactorsFor(factor, value as string[])
          }
          className="space-y-3"
        >
          {factor.subfactors.map((subfactor, subfactorIndex) => (
            <SubfactorItem
              key={subfactor.id}
              factor={factor}
              subfactor={subfactor}
              subfactorIndex={subfactorIndex}
              readOnly={readOnly}
              updateFactor={updateFactor}
              updateSubfactor={updateSubfactor}
              updateCriterion={updateCriterion}
            />
          ))}
        </Accordion>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={readOnly}
          onClick={() => addSubfactor(factor)}
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar subfactor
        </Button>
      </AccordionContent>
    </AccordionItem>
  );
}
