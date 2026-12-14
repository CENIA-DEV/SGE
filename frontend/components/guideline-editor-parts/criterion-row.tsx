"use client";

import type {
  GuidelineCriterion,
  GuidelineSubfactor,
} from "@/lib/guideline-draft";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScoreInput } from "@/components/guideline-editor-parts/inputs";
import type {
  UpdateCriterion,
  UpdateSubfactor,
} from "@/components/guideline-editor-parts/factor-actions";

export function CriterionRow({
  factorId,
  subfactor,
  criterion,
  criterionIndex,
  readOnly,
  updateSubfactor,
  updateCriterion,
}: {
  factorId: string;
  subfactor: GuidelineSubfactor;
  criterion: GuidelineCriterion;
  criterionIndex: number;
  readOnly: boolean;
  updateSubfactor: UpdateSubfactor;
  updateCriterion: UpdateCriterion;
}) {
  return (
    <li className="border-border bg-card space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs font-medium">
          Criterio {criterionIndex + 1}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-destructive h-8"
          disabled={readOnly}
          onClick={() =>
            updateSubfactor(factorId, subfactor.id, {
              criteria: subfactor.criteria.filter((c) => c.id !== criterion.id),
            })
          }
        >
          Quitar
        </Button>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`c-name-${criterion.id}`}>Criterio</Label>
        <Textarea
          id={`c-name-${criterion.id}`}
          rows={2}
          value={criterion.criterio}
          disabled={readOnly}
          onChange={(e) =>
            updateCriterion(factorId, subfactor.id, criterion.id, {
              criterio: e.target.value,
            })
          }
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`c-p-${criterion.id}`}>Puntaje</Label>
        <ScoreInput
          id={`c-p-${criterion.id}`}
          value={criterion.puntaje}
          disabled={readOnly}
          onValueChange={(puntaje) =>
            updateCriterion(factorId, subfactor.id, criterion.id, { puntaje })
          }
        />
      </div>
    </li>
  );
}
