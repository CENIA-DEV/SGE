"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ProcessStep, StepKey } from "./process-stepper";

/** Previous / next buttons below the active step. */
export function StepNavigation({
  previousStep,
  nextStep,
  stepIndex,
  stepCount,
  nextBlocked = null,
  onSelect: setActiveStep,
}: {
  previousStep: ProcessStep | null;
  nextStep: ProcessStep | null;
  stepIndex: number;
  stepCount: number;
  /** Why the current step cannot be left forward yet, or null. */
  nextBlocked?: string | null;
  onSelect: (key: StepKey) => void;
}) {
  return (
    <nav
      aria-label="Navegación entre pasos"
      className="border-border mt-4 flex items-center justify-between gap-3 border-t pt-4"
    >
      <Button
        type="button"
        variant="outline"
        className="gap-2"
        disabled={!previousStep}
        onClick={() => previousStep && setActiveStep(previousStep.key)}
      >
        <ChevronLeft className="h-4 w-4" />
        Anterior
      </Button>

      <span className="text-muted-foreground text-center text-xs">
        {nextBlocked ?? `Paso ${stepIndex + 1} de ${stepCount}`}
      </span>

      <Button
        type="button"
        variant="outline"
        className="gap-2"
        disabled={!nextStep || Boolean(nextBlocked)}
        onClick={() => nextStep && setActiveStep(nextStep.key)}
      >
        Siguiente
        <ChevronRight className="h-4 w-4" />
      </Button>
    </nav>
  );
}
