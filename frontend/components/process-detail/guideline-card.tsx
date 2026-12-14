"use client";

import { useEffect, useMemo, useState } from "react";
import { ClipboardList, Eye, Plus, Trash2 } from "lucide-react";
import {
  listGuidelines,
  updateEvaluationProcess,
  type EvaluationProcess,
  type Guideline,
  type GuidelineSummary,
} from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxInputGroup,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox";
import { toast } from "sonner";
import { useEvaluationRun } from "@/components/evaluation-run-provider";
import {
  GenerateGuidelineDialog,
  type GenerateGuidelineInput,
} from "@/components/generate-guideline-dialog";
import {
  JOB_DESCRIPTION_MAX_LENGTH,
  JOB_DESCRIPTION_MIN_LENGTH,
  processGuidelineName,
  processJobDescription,
} from "@/lib/guideline-draft";
import { SectionHeading } from "./section-heading";
import { GuidelineViewDialog } from "./guideline-view-dialog";

/** The pauta step: pick, view, clear or generate the process's guideline. */
export function GuidelineCard({
  process,
  canEdit,
  evaluated,
  onUpdated,
  isAdmin,
  hidden,
}: {
  process: EvaluationProcess;
  canEdit: boolean;
  evaluated: boolean;
  onUpdated: (p: EvaluationProcess) => void;
  isAdmin: boolean;
  hidden: boolean;
}) {
  const { startGuideline } = useEvaluationRun();
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  // The prompt Gemini gets. Checked before opening the dialog: a process with
  // no job profile registered sends just its name, which the API rejects with
  // a 422 — after the user has already sat through the generation animation.
  const jobDescription = processJobDescription(process);
  const [guidelines, setGuidelines] = useState<Guideline[]>([]);
  const [savingGuideline, setSavingGuideline] = useState(false);
  const [guidelineViewOpen, setGuidelineViewOpen] = useState(false);

  const isAdminAccess = process.my_access === "admin";
  const guidelineEditorContext = {
    basePath: isAdmin ? "/admin/pautas" : "/pautas",
    processId: process.id,
    processName: process.name,
    access: (isAdminAccess ? "admin" : "owner") as "owner" | "admin",
    returnHref: isAdmin
      ? `/admin/procesos/${process.id}`
      : `/procesos/${process.id}`,
  };

  useEffect(() => {
    let cancelled = false;
    listGuidelines().then((rows) => {
      if (!cancelled) setGuidelines(rows);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // The process's own pauta may be missing from the list (e.g. one the viewer
  // can no longer browse), so it is added from the summary embedded in it.
  const guidelineOptions = useMemo((): GuidelineSummary[] => {
    const current = process.guideline;
    if (!current || guidelines.some((g) => g.id === current.id)) {
      return guidelines;
    }
    return [current, ...guidelines];
  }, [guidelines, process.guideline]);

  const selectedGuideline = useMemo(
    () => guidelineOptions.find((g) => g.id === process.guideline_id) ?? null,
    [guidelineOptions, process.guideline_id],
  );

  const associateGuideline = async (id: string) => {
    if (!canEdit) return;
    const selected = guidelineOptions.find((g) => g.id === id);
    if (!selected) return;
    setSavingGuideline(true);
    const result = await updateEvaluationProcess(process, {
      guideline_id: selected.id,
    });
    setSavingGuideline(false);
    if (!result.ok || !result.process) {
      toast.error(result.error ?? "No se pudo asociar la pauta.");
      return;
    }
    onUpdated(result.process);
    toast.success("Pauta asociada al proceso");
  };

  const clearGuideline = async () => {
    if (!canEdit || savingGuideline || !process.guideline_id) return;
    setSavingGuideline(true);
    const result = await updateEvaluationProcess(process, {
      guideline_id: null,
    });
    setSavingGuideline(false);
    if (!result.ok || !result.process) {
      toast.error(result.error ?? "No se pudo quitar la pauta.");
      return;
    }
    onUpdated(result.process);
    toast.success("Pauta quitada del proceso");
  };

  const hasGuideline = Boolean(process.guideline_id);

  return (
    <>
      <div hidden={hidden}>
        <Card className="border-border bg-card p-6 shadow-none">
          <SectionHeading
            icon={ClipboardList}
            title="Asociar pauta de evaluación"
            subtitle={
              evaluated
                ? "Pauta utilizada en la evaluación"
                : "Elige una pauta existente para este proceso"
            }
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={!canEdit}
                onClick={() => {
                  if (jobDescription.length < JOB_DESCRIPTION_MIN_LENGTH) {
                    toast.error("Falta el perfil del cargo", {
                      description:
                        "Completa el perfil requerido del proceso para poder elaborar una pauta.",
                    });
                    return;
                  }
                  if (jobDescription.length > JOB_DESCRIPTION_MAX_LENGTH) {
                    toast.error("El perfil del cargo es demasiado extenso", {
                      description: `Resume el perfil requerido: el generador acepta hasta ${JOB_DESCRIPTION_MAX_LENGTH.toLocaleString("es-CL")} caracteres.`,
                    });
                    return;
                  }
                  setGenerateDialogOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Crear pauta
              </Button>
            }
          />

          <div className="space-y-1.5">
            <Label htmlFor="pauta">Pauta de evaluación</Label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
                {evaluated ? (
                  <div className="border-input bg-muted/30 text-foreground flex h-8 items-center truncate rounded-lg border px-2.5 text-sm">
                    {process.guideline?.name ?? "Sin pauta asociada"}
                  </div>
                ) : (
                  <Combobox
                    items={guidelineOptions}
                    value={selectedGuideline}
                    onValueChange={(value) => {
                      const selected = value as GuidelineSummary | null;
                      if (selected) void associateGuideline(selected.id);
                    }}
                    itemToStringLabel={(item) => item?.name ?? ""}
                    isItemEqualToValue={(a, b) => a.id === b.id}
                    disabled={!canEdit}
                  >
                    <ComboboxInputGroup>
                      <ComboboxInput
                        id="pauta"
                        placeholder="Buscar pauta por nombre…"
                        disabled={savingGuideline || !canEdit}
                      />
                      <ComboboxTrigger aria-label="Abrir lista de pautas" />
                    </ComboboxInputGroup>
                    <ComboboxContent>
                      <ComboboxEmpty>
                        {guidelineOptions.length === 0
                          ? "No hay pautas disponibles."
                          : "Sin coincidencias."}
                      </ComboboxEmpty>
                      <ComboboxList>
                        {(item: Guideline) => (
                          <ComboboxItem key={item.id} value={item}>
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="truncate font-medium">
                                {item.name}
                              </span>
                              <span className="text-muted-foreground truncate text-xs">
                                {item.created_by_name
                                  ? `Creada por ${item.created_by_name}`
                                  : "Plantilla del sistema"}
                              </span>
                            </span>
                          </ComboboxItem>
                        )}
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                )}
              </div>
              {hasGuideline ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => setGuidelineViewOpen(true)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Visualizar pauta
                </Button>
              ) : null}
              {hasGuideline && canEdit ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={savingGuideline}
                  onClick={() => void clearGuideline()}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {savingGuideline ? "Quitando…" : "Quitar pauta"}
                </Button>
              ) : null}
            </div>
            <p className="text-muted-foreground text-xs">
              {process.guideline
                ? `Puntaje máximo: ${process.guideline.score}`
                : "Pendiente de asociar."}
            </p>
          </div>
        </Card>
      </div>

      <GuidelineViewDialog
        open={guidelineViewOpen}
        onOpenChange={setGuidelineViewOpen}
        guidelineId={process.guideline_id}
        canEdit={canEdit && !evaluated}
        editorContext={guidelineEditorContext}
      />

      <GenerateGuidelineDialog
        open={generateDialogOpen}
        onOpenChange={setGenerateDialogOpen}
        onConfirm={(input: GenerateGuidelineInput) => {
          void startGuideline({
            name: processGuidelineName(process.name),
            staffCategory: input.staffCategory,
            jobDescription,
            basePath: guidelineEditorContext.basePath,
            linkToProcess: {
              processId: guidelineEditorContext.processId,
              access: guidelineEditorContext.access,
              returnHref: guidelineEditorContext.returnHref,
            },
          });
        }}
      />
    </>
  );
}
