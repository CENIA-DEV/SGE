"use client";

import { Plus } from "lucide-react";
import {
  emptyCriterion,
  formatPoints,
  subfactorMaxScore,
  type GuidelineFactor,
  type GuidelineSubfactor,
} from "@/lib/guideline-draft";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { NameTextarea } from "@/components/guideline-editor-parts/inputs";
import { CriterionRow } from "@/components/guideline-editor-parts/criterion-row";
import type {
  UpdateCriterion,
  UpdateFactor,
  UpdateSubfactor,
} from "@/components/guideline-editor-parts/factor-actions";

export function SubfactorItem({
  factor,
  subfactor,
  subfactorIndex,
  readOnly,
  updateFactor,
  updateSubfactor,
  updateCriterion,
}: {
  factor: GuidelineFactor;
  subfactor: GuidelineSubfactor;
  subfactorIndex: number;
  readOnly: boolean;
  updateFactor: UpdateFactor;
  updateSubfactor: UpdateSubfactor;
  updateCriterion: UpdateCriterion;
}) {
  return (
    <AccordionItem
      value={subfactor.id}
      className="border-border bg-muted/30 overflow-hidden rounded-lg border"
    >
      <AccordionTrigger className="hover:bg-muted/60 px-4 py-3">
        <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
          <span className="text-foreground min-w-0 text-sm font-medium break-words">
            Subfactor {subfactorIndex + 1}:{" "}
            {subfactor.subfactor || "Sin nombre"}
          </span>
          <span className="text-muted-foreground shrink-0 text-xs">
            {subfactor.criteria.length} criterio
            {subfactor.criteria.length === 1 ? "" : "s"} · máx.{" "}
            {formatPoints(subfactorMaxScore(subfactor))}
          </span>
        </div>
      </AccordionTrigger>
      <AccordionContent className="space-y-3 px-4 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor={`subfactor-${subfactor.id}`}>
              Subfactor {subfactorIndex + 1}
            </Label>
            <NameTextarea
              id={`subfactor-${subfactor.id}`}
              value={subfactor.subfactor}
              disabled={readOnly}
              onValueChange={(value) =>
                updateSubfactor(factor.id, subfactor.id, {
                  subfactor: value,
                })
              }
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-destructive h-8"
            disabled={readOnly}
            onClick={() =>
              updateFactor(factor.id, {
                subfactors: factor.subfactors.filter(
                  (s) => s.id !== subfactor.id,
                ),
              })
            }
          >
            Quitar subfactor
          </Button>
        </div>

        <ul className="space-y-3">
          {subfactor.criteria.map((criterion, criterionIndex) => (
            <CriterionRow
              key={criterion.id}
              factorId={factor.id}
              subfactor={subfactor}
              criterion={criterion}
              criterionIndex={criterionIndex}
              readOnly={readOnly}
              updateSubfactor={updateSubfactor}
              updateCriterion={updateCriterion}
            />
          ))}
        </ul>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={readOnly}
          onClick={() =>
            updateSubfactor(factor.id, subfactor.id, {
              criteria: [...subfactor.criteria, emptyCriterion()],
            })
          }
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar criterio
        </Button>
      </AccordionContent>
    </AccordionItem>
  );
}
