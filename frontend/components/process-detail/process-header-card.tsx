"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { updateEvaluationProcess, type EvaluationProcess } from "@/lib/api";
import { StatusBadge } from "@/components/status-badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CharCount } from "@/components/char-count";
import { PROCESS_NAME_MAX_LENGTH } from "@/lib/limits";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { toast } from "sonner";

/** Code, status, editable name and delete action at the top of the page. */
export function ProcessHeaderCard({
  process,
  onUpdated,
  listHref,
  canEdit,
  canDelete,
  busy,
  onRequestDelete,
}: {
  process: EvaluationProcess;
  onUpdated: (p: EvaluationProcess) => void;
  listHref: string;
  canEdit: boolean;
  canDelete: boolean;
  busy: boolean;
  onRequestDelete: () => void;
}) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(process.name);
  const [savingName, setSavingName] = useState(false);

  const cancelNameEdit = () => {
    setNameDraft(process.name);
    setEditingName(false);
  };

  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || savingName) return;
    const next = nameDraft.trim();
    if (!next) {
      toast.error("El nombre es obligatorio.");
      return;
    }
    if (next === process.name) {
      setEditingName(false);
      return;
    }

    setSavingName(true);
    const result = await updateEvaluationProcess(process, { name: next });
    setSavingName(false);

    if (!result.ok || !result.process) {
      toast.error(result.error ?? "No se pudo actualizar el nombre.");
      return;
    }

    onUpdated(result.process);
    setEditingName(false);
    toast.success("Nombre actualizado.");
  };

  return (
    <Card className="border-border bg-card mb-4 p-6 shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <Link href={listHref} className="gob-link-back mb-3 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" /> Volver
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <span className="border-border bg-surface text-muted-foreground rounded-md border px-2 py-0.5 text-xs font-medium tracking-wider uppercase">
              {process.code}
            </span>
            <StatusBadge status={process.status} evaluating={busy} />
            {!canEdit ? (
              <span className="text-muted-foreground text-xs">
                Solo lectura
              </span>
            ) : null}
          </div>

          {editingName && canEdit ? (
            <form
              onSubmit={saveName}
              className="mt-2 flex max-w-xl flex-wrap items-center gap-2"
            >
              <Input
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="text-foreground h-11 flex-1 text-xl font-semibold"
                aria-label="Nombre del proceso"
                aria-describedby="process-name-count"
                maxLength={PROCESS_NAME_MAX_LENGTH}
                autoFocus
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={savingName}
                onClick={cancelNameEdit}
              >
                Cancelar
              </Button>
              <Button type="submit" size="sm" disabled={savingName}>
                {savingName ? "Guardando…" : "Guardar"}
              </Button>
              <CharCount
                id="process-name-count"
                value={nameDraft}
                max={PROCESS_NAME_MAX_LENGTH}
                className="basis-full"
              />
            </form>
          ) : (
            <div className="mt-2 flex min-w-0 items-start gap-1.5">
              <h1 className="text-foreground text-2xl leading-tight font-semibold tracking-tight text-balance sm:text-3xl">
                {process.name}
              </h1>
              {canEdit && !busy ? (
                <TooltipProvider delay={300}>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="text-muted-foreground mt-1 shrink-0"
                          onClick={() => {
                            setNameDraft(process.name);
                            setEditingName(true);
                          }}
                          aria-label="Editar nombre"
                        />
                      }
                    >
                      <Pencil className="h-4 w-4" />
                    </TooltipTrigger>
                    <TooltipContent>Editar nombre</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              ) : null}
            </div>
          )}
        </div>

        {canDelete ? (
          <TooltipProvider delay={300}>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    className="text-destructive hover:bg-destructive/10 gap-2"
                    disabled={busy}
                    onClick={onRequestDelete}
                    aria-label="Eliminar proceso"
                  />
                }
              >
                <Trash2 className="h-4 w-4" /> Eliminar
              </TooltipTrigger>
              <TooltipContent>
                {busy
                  ? "Espera a que termine la evaluación"
                  : "Eliminar proceso"}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : null}
      </div>
    </Card>
  );
}
