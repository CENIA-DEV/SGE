"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteEvaluationProcess, type EvaluationProcess } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";

/** Confirms and performs a permanent process deletion. */
export function DeleteProcessDialog({
  process,
  open: deleteOpen,
  onOpenChange: setDeleteOpen,
  canDelete,
  listHref,
}: {
  process: EvaluationProcess;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canDelete: boolean;
  listHref: string;
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async () => {
    if (!canDelete || deleting) return;
    setDeleting(true);
    const result = await deleteEvaluationProcess(process);
    setDeleting(false);
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo eliminar el proceso.");
      return;
    }
    setDeleteOpen(false);
    toast.success("Proceso eliminado.");
    router.push(listHref);
  };

  return (
    <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Estás seguro de eliminar el proceso?</DialogTitle>
          <DialogDescription>
            Esta acción eliminará el proceso de forma permanente y no se puede
            deshacer.
          </DialogDescription>
        </DialogHeader>
        <div className="border-border bg-surface rounded-md border px-3 py-2">
          <p className="text-muted-foreground text-xs">Proceso</p>
          <p className="text-foreground text-sm font-medium">{process.name}</p>
          <p className="text-muted-foreground mt-0.5 text-xs">
            Código: {process.code}
          </p>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={deleting}
            onClick={() => setDeleteOpen(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={deleting}
            onClick={() => void confirmDelete()}
          >
            {deleting ? "Eliminando…" : "Sí, eliminar proceso"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
