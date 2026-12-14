"use client";

import { useState, type FormEvent } from "react";
import {
  updateOwnProfile,
  type CurrentUser,
  type ProfileUpdatePayload,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

type ProfileFields = {
  name: string;
  rut: string;
  position: string;
  institution: string;
  unit: string;
  phone: string;
};

function fieldsFromUser(user: CurrentUser): ProfileFields {
  return {
    name: user.name ?? "",
    rut: user.rut ?? "",
    position: user.position ?? "",
    institution: user.institution ?? "",
    unit: user.unit ?? "",
    phone: user.phone ?? "",
  };
}

function toPayload(fields: ProfileFields): ProfileUpdatePayload {
  return {
    name: fields.name.trim(),
    rut: fields.rut.trim() || undefined,
    position: fields.position.trim() || undefined,
    institution: fields.institution.trim() || undefined,
    unit: fields.unit.trim() || undefined,
    phone: fields.phone.trim() || undefined,
  };
}

/** Editable self-profile form. Email is always read-only.
 * Evaluators can only change their phone; other fields require an admin.
 * Remount with key={user.id} when switching users so draft state resets.
 */
export function EditableProfileForm({
  user,
  onSaved,
}: {
  user: CurrentUser;
  onSaved?: (user: CurrentUser) => void;
}) {
  const [fields, setFields] = useState(() => fieldsFromUser(user));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const phoneOnly = user.role === "evaluador";

  const baseline = fieldsFromUser(user);
  const dirty = phoneOnly
    ? fields.phone !== baseline.phone
    : fields.name !== baseline.name ||
      fields.rut !== baseline.rut ||
      fields.position !== baseline.position ||
      fields.institution !== baseline.institution ||
      fields.unit !== baseline.unit ||
      fields.phone !== baseline.phone;

  const set =
    (key: keyof ProfileFields) => (e: React.ChangeEvent<HTMLInputElement>) => {
      setFields((prev) => ({ ...prev, [key]: e.target.value }));
      setError(null);
    };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!dirty || submitting) return;
    if (!fields.name.trim()) {
      setError("El nombre es obligatorio.");
      return;
    }

    setSubmitting(true);
    const result = await updateOwnProfile(toPayload(fields));
    setSubmitting(false);

    if (!result.ok || !result.user) {
      setError(result.error ?? "No se pudo guardar el perfil.");
      toast.error(result.error ?? "No se pudo guardar el perfil.");
      return;
    }

    onSaved?.(result.user);
    toast.success("Perfil actualizado correctamente.");
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {phoneOnly ? (
        <p className="text-muted-foreground text-sm leading-relaxed">
          Solo puedes modificar tu teléfono. Para corregir otro dato, contacta a
          un administrador.
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="profile-name">Nombre completo *</Label>
          <Input
            id="profile-name"
            value={fields.name}
            onChange={set("name")}
            required
            disabled={phoneOnly}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-rut">RUT</Label>
          <Input
            id="profile-rut"
            value={fields.rut}
            onChange={set("rut")}
            disabled={phoneOnly}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="profile-email">Correo institucional</Label>
          <Input id="profile-email" type="email" value={user.email} disabled />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-position">Cargo</Label>
          <Input
            id="profile-position"
            value={fields.position}
            onChange={set("position")}
            disabled={phoneOnly}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-phone">Teléfono</Label>
          <Input
            id="profile-phone"
            type="tel"
            value={fields.phone}
            onChange={set("phone")}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-institution">Institución</Label>
          <Input
            id="profile-institution"
            value={fields.institution}
            onChange={set("institution")}
            disabled={phoneOnly}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-unit">Unidad</Label>
          <Input
            id="profile-unit"
            value={fields.unit}
            onChange={set("unit")}
            disabled={phoneOnly}
          />
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={!dirty || submitting}>
          {submitting ? "Guardando…" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
