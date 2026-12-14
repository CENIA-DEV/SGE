"use client";

import { Check, Lock, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StepKey = "perfil" | "pauta" | "postulaciones" | "evaluacion";

export type StepState = "done" | "current" | "pending" | "locked" | "running";

export type ProcessStep = {
  key: StepKey;
  label: string;
  hint: string;
  icon: LucideIcon;
  state: StepState;
  /** Not reachable yet; the hint says why. */
  disabled?: boolean;
};

function StepBullet({
  step,
  isActive,
  className,
}: {
  step: ProcessStep;
  isActive: boolean;
  className?: string;
}) {
  const done = step.state === "done";
  const running = step.state === "running";
  const Icon = step.icon;

  return (
    <span
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition-colors",
        done && "border-primary bg-primary text-primary-foreground",
        running && "border-primary bg-primary/10 text-primary gob-halo",
        !done && !running && isActive && "border-primary text-primary bg-card",
        !done &&
          !running &&
          !isActive &&
          "border-border bg-card text-muted-foreground",
        className,
      )}
    >
      {done ? (
        <Check className="h-4 w-4" strokeWidth={3} />
      ) : step.state === "locked" ? (
        <Lock className="h-4 w-4" />
      ) : (
        <Icon className="h-4 w-4" />
      )}
    </span>
  );
}

/**
 * Process stepper, in two shapes:
 *
 * - `vertical` — the desktop sidebar, sitting under the process info.
 * - `horizontal` — the narrow-screen strip, scrollable, shown above the step
 *   content so the navigation stays within thumb reach.
 *
 * Steps stay reachable once a run is queued (they show their content
 * read-only), so `locked` is only a visual cue; a step is a disabled button
 * only when the step flags it `disabled`.
 */
export function ProcessStepper({
  steps,
  active,
  onSelect,
  orientation = "vertical",
}: {
  steps: ProcessStep[];
  active: StepKey;
  onSelect: (key: StepKey) => void;
  orientation?: "vertical" | "horizontal";
}) {
  const focusRing =
    "focus-visible:outline-[var(--gob-focus)] focus-visible:outline-2 focus-visible:outline-offset-2";

  if (orientation === "horizontal") {
    return (
      <ol className="-mx-1 flex snap-x gap-1 overflow-x-auto px-1 pb-1">
        {steps.map((step, index) => {
          const isActive = step.key === active;
          return (
            <li key={step.key} className="snap-start">
              <button
                type="button"
                disabled={step.disabled}
                onClick={() => onSelect(step.key)}
                aria-current={isActive ? "step" : undefined}
                className={cn(
                  "flex w-[9.5rem] flex-col items-start gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors",
                  focusRing,
                  "disabled:cursor-not-allowed disabled:opacity-60",
                  isActive
                    ? "border-primary bg-primary/5"
                    : "border-border bg-card hover:bg-muted/60 disabled:hover:bg-card",
                )}
              >
                <StepBullet
                  step={step}
                  isActive={isActive}
                  className="h-7 w-7"
                />
                <span className="w-full min-w-0">
                  <span
                    className={cn(
                      "block truncate text-sm font-semibold",
                      isActive || step.state === "done"
                        ? "text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {index + 1}. {step.label}
                  </span>
                  <span
                    className={cn(
                      "block truncate text-xs",
                      step.state === "done"
                        ? "text-primary"
                        : "text-muted-foreground",
                    )}
                  >
                    {step.hint}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <ol className="relative">
      {steps.map((step, index) => {
        const isActive = step.key === active;
        const isLast = index === steps.length - 1;
        const done = step.state === "done";
        const nextDone = steps[index + 1]?.state === "done";

        return (
          <li key={step.key} className="relative">
            {!isLast ? (
              <span
                aria-hidden
                className={cn(
                  "absolute top-[3.25rem] left-[2.125rem] w-0.5 rounded-full",
                  "bottom-1",
                  done && nextDone
                    ? "bg-primary"
                    : done
                      ? "bg-primary/40"
                      : "bg-border",
                )}
              />
            ) : null}
            <button
              type="button"
              disabled={step.disabled}
              onClick={() => onSelect(step.key)}
              aria-current={isActive ? "step" : undefined}
              className={cn(
                "relative flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors",
                focusRing,
                "disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent",
                isActive ? "bg-primary/5" : "hover:bg-muted/60",
              )}
            >
              <StepBullet step={step} isActive={isActive} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-1.5">
                  <span className="text-muted-foreground text-xs font-medium">
                    {index + 1}
                  </span>
                  <span
                    className={cn(
                      "truncate text-sm font-semibold",
                      isActive || done
                        ? "text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {step.label}
                  </span>
                </span>
                <span
                  className={cn(
                    "mt-0.5 block truncate text-xs",
                    done ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {step.hint}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
