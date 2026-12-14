"use client";

import { Copy, History, Loader2 } from "lucide-react";
import type { GuidelineDetail } from "@/lib/api";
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

export function DeleteGuidelineDialog({
  open,
  onOpenChange,
  name,
  deleting,
  confirmDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  deleting: boolean;
  confirmDelete: () => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Estás seguro de eliminar la pauta?</DialogTitle>
          <DialogDescription>
            Esta acción eliminará la pauta de forma permanente y no se puede
            deshacer.
          </DialogDescription>
        </DialogHeader>
        <div className="border-border bg-surface rounded-md border px-3 py-2">
          <p className="text-muted-foreground text-xs">Pauta</p>
          <p className="text-foreground text-sm font-medium">{name}</p>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={deleting}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={deleting}
            onClick={() => void confirmDelete()}
          >
            {deleting ? "Eliminando…" : "Sí, eliminar pauta"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SystemVersionDialog({
  open,
  onOpenChange,
  loading,
  systemVersion,
  readOnly,
  onCopy,
  onRevert,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading: boolean;
  systemVersion: GuidelineDetail | null;
  readOnly: boolean;
  onCopy: () => void;
  onRevert: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(90vh,52rem)] w-[calc(100%-2rem)] max-w-3xl flex-col gap-4 overflow-hidden p-5 sm:p-6">
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle>Pauta original del sistema</DialogTitle>
          <DialogDescription>
            Así se generó esta pauta antes de tus ediciones.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading ? (
            <div className="text-muted-foreground flex min-h-40 items-center justify-center gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando pauta…
            </div>
          ) : !systemVersion ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              No se pudo cargar la pauta original.
            </p>
          ) : (
            <GuidelineReadOnlyView detail={systemVersion} />
          )}
        </div>

        <DialogFooter className="shrink-0">
          <Button
            type="button"
            variant="outline"
            className="gap-1.5"
            disabled={!systemVersion}
            onClick={onCopy}
          >
            <Copy className="h-3.5 w-3.5" />
            Hacer copia de esta pauta
          </Button>
          <Button
            type="button"
            className="gap-1.5"
            disabled={!systemVersion || readOnly}
            onClick={onRevert}
          >
            <History className="h-3.5 w-3.5" />
            Volver a esta versión
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
