"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight, Lock, TriangleAlert } from "lucide-react";
import {
  factorMaxScore,
  formatPoints,
  processLinkToSearchParams,
  SCORE_TOLERANCE,
  totalMaxScore,
  type GuidelineDraft,
  type GuidelineProcessLink,
} from "@/lib/guideline-draft";
import {
  adminUpdateEvaluationProcess,
  createGuideline,
  deleteGuideline,
  discardGuidelineDraft,
  getGuidelineSystemVersion,
  getMe,
  listGuidelineProcesses,
  updateGuideline,
  updateMyEvaluationProcess,
  type CurrentUser,
  type EvaluationProcess,
  type GuidelineDetail,
} from "@/lib/api";
import { useEvaluationRun } from "@/components/evaluation-run-provider";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Accordion } from "@/components/ui/accordion";
import { toast } from "sonner";
import { useFactorActions } from "@/components/guideline-editor-parts/factor-actions";
import { FactorItem } from "@/components/guideline-editor-parts/factor-item";
import {
  GuidelineMetaCard,
  type GuidelineMeta,
} from "@/components/guideline-editor-parts/guideline-meta-card";
import {
  DeleteGuidelineDialog,
  SystemVersionDialog,
} from "@/components/guideline-editor-parts/guideline-dialogs";

export type { GuidelineMeta };

type GuidelineEditorProps = {
  initial: GuidelineDraft;
  meta: GuidelineMeta | null;
  listHref: string;
  listLabel: string;
  processHref: (id: string) => string;
  processLink?: GuidelineProcessLink;
};

export function GuidelineEditor({
  initial,
  meta,
  listHref,
  listLabel,
  processHref,
  processLink,
}: GuidelineEditorProps) {
  const router = useRouter();
  const { setPendingGuideline } = useEvaluationRun();
  const [draft, setDraft] = useState<GuidelineDraft>(initial);
  const [saving, setSaving] = useState(false);
  const [processes, setProcesses] = useState<EvaluationProcess[]>([]);
  const [loadingProcesses, setLoadingProcesses] = useState(
    meta ? meta.evaluationProcessCount > 0 : false,
  );
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [me, setMe] = useState<CurrentUser | null>(null);
  const [systemViewOpen, setSystemViewOpen] = useState(false);
  const [loadingSystemVersion, setLoadingSystemVersion] = useState(false);
  const [systemVersion, setSystemVersion] = useState<GuidelineDetail | null>(
    null,
  );
  const [openFactorIds, setOpenFactorIds] = useState<string[]>([]);
  const [openSubfactorIds, setOpenSubfactorIds] = useState<string[]>([]);
  const hasProcesses = meta ? meta.evaluationProcessCount > 0 : false;
  const readOnly = meta ? meta.usedForEvaluation : false;
  const isNew = !draft.id;
  const totalScore = totalMaxScore(draft);
  // The only score rule left, and the one the API still rejects on write: an
  // approval cut a candidate could never reach.
  const factorsOverMinimum = draft.factors.filter(
    (factor) =>
      factor.puntaje_minimo_aprobacion >
      factorMaxScore(factor) + SCORE_TOLERANCE,
  );
  // Straight from the backend, which resolves it with the same helpers the
  // PUT/DELETE routes enforce with. Re-deriving it here from `me` missed the
  // scoped-admin grant (an admin managing the creator's work group), so they
  // never saw "Eliminar" on a guideline the API would have let them delete.
  const canManage = Boolean(meta?.canEdit);

  useEffect(() => {
    let cancelled = false;
    getMe().then((user) => {
      if (!cancelled) setMe(user);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hasProcesses || isNew) return;
    let cancelled = false;
    listGuidelineProcesses(initial.id!).then((result) => {
      if (cancelled) return;
      setProcesses(result);
      setLoadingProcesses(false);
    });
    return () => {
      cancelled = true;
    };
  }, [initial.id, hasProcesses, isNew]);

  const confirmDelete = async () => {
    if (deleting || isNew || !initial.id) return;
    setDeleting(true);
    const result = await deleteGuideline(initial.id);
    setDeleting(false);
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo eliminar la pauta.");
      return;
    }
    toast.success("Pauta eliminada");
    router.push(listHref);
  };

  const goBack = () => {
    if (isNew) {
      // Clearing is not conditional on `draft_id`: a copy made from the
      // system-version dialog has no draft id, and leaving it parked meant the
      // next visit to /pautas/nueva reopened the abandoned copy.
      setPendingGuideline(null);
      // Leaving without saving abandons the generated draft: nothing else would
      // ever reference its GCS object, so tell the server to drop it.
      if (draft.draft_id) void discardGuidelineDraft(draft.draft_id);
    }
    router.back();
  };

  const openSystemVersion = async () => {
    if (isNew || !initial.id) return;
    setSystemViewOpen(true);
    if (systemVersion) return;
    setLoadingSystemVersion(true);
    const result = await getGuidelineSystemVersion(initial.id);
    setLoadingSystemVersion(false);
    if (!result) {
      toast.error("No se pudo cargar la versión original del sistema.");
      return;
    }
    setSystemVersion(result);
  };

  const copySystemVersion = () => {
    if (!systemVersion) return;
    setPendingGuideline({
      draft: {
        name: `${systemVersion.name} (copia)`,
        factors: systemVersion.factors,
      },
      linkToProcess: processLink,
    });
    setSystemViewOpen(false);
    // Carry the process link through the query string too, so the copy still
    // gets associated back to the process it was made from.
    const query = processLink
      ? `?${processLinkToSearchParams(processLink)}`
      : "";
    router.push(`${listHref}/nueva${query}`);
  };

  const revertToSystemVersion = () => {
    if (!systemVersion) return;
    setDraft((prev) => ({
      ...prev,
      name: systemVersion.name,
      factors: systemVersion.factors,
    }));
    setSystemViewOpen(false);
    toast.success(
      "Se restauró la versión original del sistema. Guarda los cambios para confirmarlo.",
    );
  };

  const {
    update,
    setFactors,
    openSubfactorsFor,
    setOpenSubfactorsFor,
    addSubfactor,
    updateFactor,
    updateSubfactor,
    updateCriterion,
  } = useFactorActions({
    draft,
    setDraft,
    openSubfactorIds,
    setOpenSubfactorIds,
  });

  const save = async () => {
    setSaving(true);
    try {
      let guidelineId: string = draft.id ?? "";

      if (isNew) {
        const createResult = await createGuideline({
          name: draft.name,
          factors: draft.factors,
          for_process_id: processLink?.processId,
          system_draft_id: draft.draft_id,
        });
        if (!createResult.ok || !createResult.guideline) {
          toast.error("No se pudo guardar la pauta", {
            description: createResult.error,
          });
          return;
        }
        guidelineId = createResult.guideline.id;
        // Record the id right away: saving again must update this guideline,
        // not create a second one.
        setDraft((prev) => ({ ...prev, id: guidelineId }));
      } else {
        const result = await updateGuideline(guidelineId, {
          name: draft.name,
          factors: draft.factors,
        });
        if (!result.ok) {
          toast.error("No se pudo guardar la pauta", {
            description: result.error,
          });
          return;
        }
      }

      if (!processLink) {
        toast.success("Pauta guardada");
        if (isNew) {
          router.replace(`${listHref}/${guidelineId}`);
          // Only now: the parked draft has a real guideline behind it, and the
          // editor is on its way out. Otherwise the persisted copy would reopen
          // this editor as "new" on the next visit to /pautas/nueva.
          setPendingGuideline(null);
        }
        return;
      }

      // `for_process_id` already attached a new guideline to the process in the
      // same request; re-attaching it could only report a failure for a link
      // that was in fact made.
      if (isNew) {
        toast.success("Pauta guardada y asociada al proceso");
        router.push(processLink.returnHref);
        setPendingGuideline(null);
        return;
      }

      const linked =
        processLink.access === "admin"
          ? await adminUpdateEvaluationProcess(processLink.processId, {
              guideline_id: guidelineId,
            })
          : await updateMyEvaluationProcess(processLink.processId, {
              guideline_id: guidelineId,
            });
      if (!linked.ok) {
        // The pending draft is deliberately kept: the guideline was saved but
        // is unattached, so the user stays in the editor and can press Guardar
        // again to retry the link.
        toast.error("Pauta guardada, pero no se pudo asociar al proceso", {
          description: linked.error,
        });
        return;
      }
      toast.success("Pauta guardada y asociada al proceso");
      router.push(processLink.returnHref);
      setPendingGuideline(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-enter">
      <div className="mx-auto max-w-4xl">
        <div className="text-muted-foreground mb-4 flex items-center gap-1 text-xs">
          <Link href={listHref} className="gob-link">
            {listLabel}
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-foreground">Editar pauta</span>
        </div>

        <div className="mb-6">
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">
            Revisa y ajusta la pauta
          </h1>
          <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
            Ajusta factores, subfactores y criterios. Cada criterio es un tramo
            alternativo: un postulante califica en uno solo por subfactor. El
            puntaje máximo de cada factor se calcula automáticamente.
          </p>
        </div>
      </div>

      <div className="sticky top-0 z-20 mb-6">
        <Card className="border-border bg-card mx-auto max-w-4xl space-y-2 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-foreground text-sm font-medium">
              Puntaje total de la pauta
            </p>
            <p className="text-primary text-sm font-semibold">
              {formatPoints(totalScore)}
            </p>
          </div>
        </Card>
      </div>

      <div className="mx-auto max-w-4xl space-y-5">
        {meta && (
          <GuidelineMetaCard
            meta={meta}
            me={me}
            hasProcesses={hasProcesses}
            loadingProcesses={loadingProcesses}
            processes={processes}
            processHref={processHref}
            canManage={canManage}
            isNew={isNew}
            openSystemVersion={openSystemVersion}
            setDeleteOpen={setDeleteOpen}
          />
        )}

        {readOnly && meta ? (
          <div className="border-warning/40 bg-warning-muted flex items-start gap-2 rounded-lg border px-4 py-3 text-sm">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Esta pauta ya se usó para evaluar un proceso. No es posible
              editarla.
            </p>
          </div>
        ) : null}

        <div className="m-0 min-w-0 space-y-5 border-0 p-0">
          <Card className="border-border bg-card relative overflow-hidden p-6 shadow-none">
            <div className="bg-primary/80 absolute inset-x-0 top-0 h-0.5" />
            <div className="space-y-1.5">
              <Label htmlFor="guideline-name">Nombre de la pauta</Label>
              <Input
                id="guideline-name"
                value={draft.name}
                disabled={readOnly}
                onChange={(e) => update({ name: e.target.value })}
              />
            </div>
          </Card>

          <Accordion
            multiple
            value={openFactorIds}
            onValueChange={(value) => setOpenFactorIds(value as string[])}
            className="space-y-4"
          >
            {draft.factors.map((factor, factorIndex) => (
              <FactorItem
                key={factor.id}
                factor={factor}
                factorIndex={factorIndex}
                factors={draft.factors}
                readOnly={readOnly}
                openSubfactorIds={openSubfactorsFor(factor)}
                setFactors={setFactors}
                setOpenSubfactorsFor={setOpenSubfactorsFor}
                addSubfactor={addSubfactor}
                updateFactor={updateFactor}
                updateSubfactor={updateSubfactor}
                updateCriterion={updateCriterion}
              />
            ))}
          </Accordion>

          {factorsOverMinimum.length > 0 ? (
            <div className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border px-3 py-2 text-sm">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                No puedes guardar: el puntaje mínimo de aprobación de{" "}
                {factorsOverMinimum.map((factor) => factor.factor).join(", ")}{" "}
                supera su puntaje máximo.
              </p>
            </div>
          ) : null}
        </div>

        <div className="border-border flex flex-wrap items-center justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={goBack}>
            Volver
          </Button>
          <Button
            type="button"
            onClick={save}
            disabled={saving || readOnly || factorsOverMinimum.length > 0}
          >
            {saving ? "Guardando…" : "Guardar pauta"}
          </Button>
        </div>
      </div>

      <DeleteGuidelineDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        name={draft.name}
        deleting={deleting}
        confirmDelete={confirmDelete}
      />

      <SystemVersionDialog
        open={systemViewOpen}
        onOpenChange={setSystemViewOpen}
        loading={loadingSystemVersion}
        systemVersion={systemVersion}
        readOnly={readOnly}
        onCopy={copySystemVersion}
        onRevert={revertToSystemVersion}
      />
    </div>
  );
}
