"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Briefcase, ChevronRight } from "lucide-react";
import { createMyEvaluationProcess } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { CharCount } from "@/components/char-count";
import {
  PROCESS_NAME_MAX_LENGTH,
  PROCESS_REQUIRED_PROFILE_MAX_LENGTH,
} from "@/lib/limits";

export default function NewProcessPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [requiredProfile, setRequiredProfile] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = Boolean(name.trim()) && !submitting;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setError(null);

    try {
      const result = await createMyEvaluationProcess({
        name: name.trim(),
        required_profile: requiredProfile.trim() || null,
      });

      if (!result.ok || !result.process) {
        setError(result.error ?? "No se pudo crear el proceso.");
        return;
      }

      toast.success("Proceso creado correctamente", {
        description: `${result.process.code} · ${result.process.name}.`,
      });
      router.push(`/procesos/${result.process.id}`);
    } catch {
      setError(
        "No se pudo contactar al servidor. Revisa tu conexión e intenta de nuevo.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-enter mx-auto max-w-3xl">
      <div className="text-muted-foreground mb-4 flex items-center gap-1 text-xs">
        <Link href="/panel" className="gob-link">
          Panel del evaluador
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="text-foreground">Nuevo proceso</span>
      </div>

      <div className="mb-6">
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Nuevo proceso de evaluación
        </h1>
        <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
          Define el cargo y el perfil. Luego podrás asociar la pauta y cargar
          los CVs.
        </p>
      </div>

      <form onSubmit={submit} className="space-y-5">
        <Card className="border-border bg-card relative overflow-hidden p-6 shadow-none">
          <div className="bg-primary/80 absolute inset-x-0 top-0 h-0.5" />
          <div className="mb-5 flex items-center gap-2">
            <div className="bg-primary/10 text-primary flex h-8 w-8 items-center justify-center rounded-md">
              <Briefcase className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-foreground text-sm font-semibold">
                Datos del cargo
              </h2>
              <p className="text-muted-foreground text-xs">
                Identificación del proceso de evaluación
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cargo">Nombre del proceso / cargo *</Label>
              <Input
                id="cargo"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Analista de Políticas Públicas"
                maxLength={PROCESS_NAME_MAX_LENGTH}
                aria-describedby="cargo-count"
                required
              />
              <CharCount
                id="cargo-count"
                value={name}
                max={PROCESS_NAME_MAX_LENGTH}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="perfil">Perfil requerido</Label>
              <Textarea
                id="perfil"
                value={requiredProfile}
                onChange={(e) => setRequiredProfile(e.target.value)}
                placeholder="Formación, experiencia mínima, competencias esperadas…"
                rows={4}
                maxLength={PROCESS_REQUIRED_PROFILE_MAX_LENGTH}
                aria-describedby="perfil-count"
              />
              <CharCount
                id="perfil-count"
                value={requiredProfile}
                max={PROCESS_REQUIRED_PROFILE_MAX_LENGTH}
              />
            </div>
          </div>
        </Card>

        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : null}

        <div className="border-border flex flex-wrap items-center justify-end gap-2 border-t pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/panel")}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={!canSubmit}>
            {submitting ? "Creando…" : "Crear proceso"}
          </Button>
        </div>
      </form>
    </div>
  );
}
