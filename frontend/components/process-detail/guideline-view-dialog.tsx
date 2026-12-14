"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import {
  duplicateGuideline,
  getGuideline,
  type GuidelineDetail,
} from "@/lib/api";
import {
  processGuidelineName,
  processLinkToSearchParams,
  type GuidelineProcessLink,
} from "@/lib/guideline-draft";
import { GuidelineReadOnlyView } from "@/components/guideline-read-only-view";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type GuidelineEditorContext = GuidelineProcessLink & {
  /** e.g. /pautas or /admin/pautas */
  basePath: string;
  /** Used to name a copy the same way "Crear pauta" names a new draft. */
  processName?: string;
};

function GuidelineViewBody({
  guidelineId,
  canEdit,
  editorContext,
}: {
  guidelineId: string;
  canEdit: boolean;
  editorContext: GuidelineEditorContext;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<GuidelineDetail | null>(null);
  const [forking, setForking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getGuideline(guidelineId).then((result) => {
      if (cancelled) return;
      setDetail(result);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [guidelineId]);

  const goToEditor = (id: string) => {
    const params = processLinkToSearchParams(editorContext);
    router.push(`${editorContext.basePath}/${id}?${params}`);
  };

  const handleEdit = () => {
    if (!detail || detail.used_for_evaluation) return;
    goToEditor(detail.id);
  };

  const handleDuplicate = async () => {
    if (!detail || forking) return;
    setForking(true);
    const result = await duplicateGuideline(detail.id, {
      for_process_id: editorContext.processId,
      name: editorContext.processName
        ? processGuidelineName(editorContext.processName)
        : undefined,
    });
    setForking(false);
    if (!result.ok || !result.guideline) {
      toast.error("No se pudo crear una copia de la pauta", {
        description: result.error,
      });
      return;
    }
    toast.success("Se creó una copia de la pauta para este proceso");
    goToEditor(result.guideline.id);
  };

  return (
    <>
      <DialogHeader className="shrink-0 pr-8">
        <DialogTitle>Pauta de evaluación</DialogTitle>
        <DialogDescription>
          {detail
            ? `Puntaje máximo: ${detail.score}`
            : "Vista de la pauta seleccionada"}
        </DialogDescription>
      </DialogHeader>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="text-muted-foreground flex min-h-40 items-center justify-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando pauta…
          </div>
        ) : !detail ? (
          <p className="text-muted-foreground py-8 text-center text-sm">
            No se pudo cargar la pauta.
          </p>
        ) : (
          <GuidelineReadOnlyView detail={detail} />
        )}
      </div>

      {canEdit ? (
        <DialogFooter className="shrink-0">
          <Button
            type="button"
            variant="outline"
            className="gap-1.5"
            disabled={!detail || loading || forking}
            onClick={() => void handleDuplicate()}
          >
            {forking ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {forking ? "Creando copia…" : "Crear copia de esta pauta"}
          </Button>
          {/* `can_edit` comes from the backend and is what PUT /guidelines
              actually enforces. Gating only on the process's `canEdit` offered
              this button for system guidelines and other people's pautas, so
              the user edited, saved, got a 403 and lost the changes. */}
          {detail?.can_edit ? (
            <Button
              type="button"
              variant="outline"
              className="gap-1.5"
              disabled={loading || forking || detail.used_for_evaluation}
              onClick={handleEdit}
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar pauta
            </Button>
          ) : null}
        </DialogFooter>
      ) : null}
    </>
  );
}

export function GuidelineViewDialog({
  open,
  onOpenChange,
  guidelineId,
  canEdit,
  editorContext,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  guidelineId: string | null;
  canEdit: boolean;
  editorContext: GuidelineEditorContext;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(90vh,52rem)] w-[calc(100%-2rem)] max-w-3xl flex-col gap-4 overflow-hidden p-5 sm:p-6">
        {open && guidelineId ? (
          <GuidelineViewBody
            key={guidelineId}
            guidelineId={guidelineId}
            canEdit={canEdit}
            editorContext={editorContext}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
