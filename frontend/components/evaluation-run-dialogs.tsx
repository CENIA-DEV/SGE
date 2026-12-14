"use client";

import { Loader2, Mail, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  EvaluationRun,
  EvaluationStartedNotice,
} from "@/components/evaluation-run-types";

/** The in-progress dialog for the running evaluation or guideline draft. */
export function EvaluationRunDialog({
  run,
  isGuideline,
  message,
  setMinimized,
}: {
  run: EvaluationRun;
  isGuideline: boolean;
  message: string;
  setMinimized: (minimized: boolean) => void;
}) {
  return (
    <Dialog
      open={!run.minimized}
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open) setMinimized(true);
      }}
    >
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isGuideline ? "Elaborando pauta" : "Iniciando evaluación"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-1">
          <div className="bg-surface/80 border-border overflow-hidden rounded-xl border">
            <video
              key={run.kind}
              src={
                isGuideline
                  ? "/illustrations/elaboracion-pauta.mp4"
                  : "/illustrations/evaluacion-curricular.mp4"
              }
              className="aspect-square w-full object-cover"
              autoPlay
              loop
              muted
              playsInline
              aria-hidden
            />
          </div>
          <div className="space-y-3">
            <div>
              <p className="text-foreground truncate text-sm font-medium">
                {run.name}
              </p>
              {run.code || run.fileName ? (
                <p className="text-muted-foreground truncate text-xs">
                  {run.code}
                  {run.fileName ? ` · ${run.fileName}` : ""}
                </p>
              ) : null}
            </div>
            {run.kind === "guideline" && (
              <>
                <div className="flex min-h-6 items-center gap-2 text-sm">
                  <Loader2 className="text-primary h-4 w-4 shrink-0 animate-spin" />
                  <span
                    key={message}
                    className="text-muted-foreground page-enter"
                  >
                    {message}
                  </span>
                </div>
                <Progress value={run.progress} className="w-full" />
              </>
            )}
          </div>
        </div>
        <DialogFooter>
          {run.kind === "evaluation" ? (
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              onClick={() => setMinimized(true)}
            >
              <Minimize2 className="h-4 w-4" />
              Minimizar
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EvaluationStartedDialog({
  startedNotice,
  dismissStartedNotice,
}: {
  startedNotice: EvaluationStartedNotice;
  dismissStartedNotice: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) dismissStartedNotice();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Evaluación en curso</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-1">
          <div className="border-primary/25 bg-primary/5 text-primary flex items-start gap-3 rounded-xl border p-4">
            <Mail className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="text-sm">
              Te enviaremos un correo en cuanto los resultados estén listos.
              Puedes cerrar esta ventana y seguir trabajando.
            </p>
          </div>
          <div>
            <p className="text-foreground truncate text-sm font-medium">
              {startedNotice.name}
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {startedNotice.code}
            </p>
          </div>
          <p className="text-muted-foreground text-sm">
            El análisis curricular tarda algunos minutos. Esta página no se
            actualiza sola: cuando recibas el aviso, vuelve al proceso y usa{" "}
            <span className="text-foreground font-medium">
              Comprobar resultados
            </span>{" "}
            para cargarlos.
          </p>
        </div>
        <DialogFooter>
          <Button type="button" onClick={dismissStartedNotice}>
            Entendido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
