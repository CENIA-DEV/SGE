"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ChevronRight } from "lucide-react";
import {
  adminCreateWorkGroup,
  adminListUsers,
  adminListWorkGroups,
  getMe,
  type PlatformUser,
} from "@/lib/api";
import {
  WorkGroupManagersPicker,
  type SelectedGroupManager,
} from "@/components/work-group-managers-picker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export default function NewWorkGroupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [administrators, setAdministrators] = useState<PlatformUser[]>([]);
  const [managers, setManagers] = useState<SelectedGroupManager[]>([]);

  useEffect(() => {
    Promise.all([getMe(), adminListUsers("admin"), adminListWorkGroups()]).then(
      ([user, admins, groups]) => {
        if (!user?.is_superuser) {
          toast.error("Solo un superadmin puede crear y asignar grupos.");
          router.replace("/admin/grupos-de-trabajo");
          return;
        }
        const assignedGroupAdminIds = new Set(
          groups.flatMap((group) =>
            (group.managers ?? [])
              .filter((manager) => !manager.is_superuser)
              .map((manager) => manager.user_id),
          ),
        );
        setAdministrators(
          admins.filter(
            (admin) =>
              admin.is_active &&
              (admin.is_superuser || !assignedGroupAdminIds.has(admin.id)),
          ),
        );
        setAllowed(true);
      },
    );
  }, [router]);

  const canSubmit = useMemo(
    () => Boolean(name.trim() && managers.length > 0 && !submitting),
    [managers.length, name, submitting],
  );

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    const result = await adminCreateWorkGroup({
      name: name.trim(),
      description: description.trim() || null,
      managed_by_ids: managers.map((manager) => manager.user_id),
    });
    setSubmitting(false);
    if (!result.ok || !result.group) {
      setError(result.error ?? "No se pudo crear el grupo.");
      return;
    }
    toast.success("Grupo creado.");
    router.push(`/admin/grupos-de-trabajo/${result.group.id}`);
  };

  if (!allowed) {
    return (
      <p className="text-muted-foreground text-sm">Verificando permisos…</p>
    );
  }

  return (
    <div className="page-enter mx-auto max-w-2xl space-y-6">
      <div>
        <nav className="text-muted-foreground mb-3 flex items-center gap-1 text-xs">
          <Link href="/admin/grupos-de-trabajo" className="gob-link">
            Grupos de trabajo
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-foreground">Nuevo</span>
        </nav>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Nuevo grupo de trabajo
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Define el grupo y asigna uno o más administradores responsables.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-5">
        <Card className="border-border space-y-4 p-6 shadow-none">
          <div className="space-y-2">
            <Label htmlFor="name">Nombre</Label>
            <Input
              id="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Comisión de selección 2026"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Descripción (opcional)</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Breve contexto del grupo"
            />
          </div>
          <WorkGroupManagersPicker
            administrators={administrators}
            selected={managers}
            onChange={setManagers}
            disabled={submitting}
          />
        </Card>

        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/admin/grupos-de-trabajo")}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={!canSubmit}>
            {submitting ? "Creando…" : "Crear grupo"}
          </Button>
        </div>
      </form>
    </div>
  );
}
