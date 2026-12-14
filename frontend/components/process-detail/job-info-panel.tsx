"use client";

import { useState, type FormEvent } from "react";
import { Pencil, UserRound } from "lucide-react";
import { updateEvaluationProcess, type EvaluationProcess } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CharCount } from "@/components/char-count";
import { PROCESS_REQUIRED_PROFILE_MAX_LENGTH } from "@/lib/limits";
import { toast } from "sonner";

export function JobInfoPanel({
  process,
  canEdit,
  onUpdated,
}: {
  process: EvaluationProcess;
  canEdit: boolean;
  onUpdated: (p: EvaluationProcess) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [requiredProfile, setRequiredProfile] = useState(
    process.required_profile ?? "",
  );
  const [saving, setSaving] = useState(false);

  const dirty =
    requiredProfile.trim() !== (process.required_profile ?? "").trim();

  const startEditing = () => {
    setRequiredProfile(process.required_profile ?? "");
    setEditing(true);
  };

  const cancel = () => {
    setRequiredProfile(process.required_profile ?? "");
    setEditing(false);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || !dirty || saving) return;

    setSaving(true);
    const result = await updateEvaluationProcess(process, {
      required_profile: requiredProfile.trim() || null,
    });
    setSaving(false);

    if (!result.ok || !result.process) {
      toast.error(result.error ?? "No se pudo guardar la información.");
      return;
    }

    onUpdated(result.process);
    setEditing(false);
    toast.success("Perfil requerido actualizado.");
  };

  if (editing && canEdit) {
    return (
      <form onSubmit={save} className="space-y-4">
        <Card className="border-border bg-card space-y-3 p-6 shadow-none">
          <div className="flex items-center gap-2">
            <UserRound className="text-primary h-4 w-4" />
            <Label htmlFor="required-profile" className="text-sm font-semibold">
              Perfil requerido
            </Label>
          </div>
          <Textarea
            id="required-profile"
            value={requiredProfile}
            onChange={(e) => setRequiredProfile(e.target.value)}
            rows={5}
            placeholder="Estudios, experiencia y competencias esperadas…"
            maxLength={PROCESS_REQUIRED_PROFILE_MAX_LENGTH}
            aria-describedby="required-profile-count"
          />
          <CharCount
            id="required-profile-count"
            value={requiredProfile}
            max={PROCESS_REQUIRED_PROFILE_MAX_LENGTH}
          />
        </Card>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={cancel}
          >
            Cancelar
          </Button>
          <Button type="submit" size="sm" disabled={!dirty || saving}>
            {saving ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <Card className="border-border bg-card p-6 shadow-none">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <UserRound className="text-primary h-4 w-4" />
          <h2 className="text-foreground text-sm font-semibold">
            Perfil requerido
          </h2>
        </div>
        {canEdit ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={startEditing}
          >
            <Pencil className="h-3.5 w-3.5" />
            Editar
          </Button>
        ) : null}
      </div>
      <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap">
        {process.required_profile?.trim() || "Sin perfil definido aún."}
      </p>
    </Card>
  );
}
