"use client";

import type { Dispatch, FormEvent, SetStateAction } from "react";
import type { PlatformUser } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  profileFromUser,
  type ProfileDraft,
} from "@/components/users/user-profile-helpers";

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {label}
      </p>
      <p className="text-foreground text-sm">{value}</p>
    </div>
  );
}

export function UserProfileSection({
  user,
  editableProfile,
  editingProfile,
  setEditingProfile,
  profileDraft,
  setProfileDraft,
  profileError,
  setProfileError,
  savingProfile,
  profileDirty,
  saveProfile,
  cancelEditProfile,
}: {
  user: PlatformUser;
  editableProfile: boolean;
  editingProfile: boolean;
  setEditingProfile: (editing: boolean) => void;
  profileDraft: ProfileDraft;
  setProfileDraft: Dispatch<SetStateAction<ProfileDraft>>;
  profileError: string | null;
  setProfileError: (error: string | null) => void;
  savingProfile: boolean;
  profileDirty: boolean;
  saveProfile: (e: FormEvent) => Promise<void>;
  cancelEditProfile: () => void;
}) {
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-foreground text-sm font-semibold">
          Datos del perfil
        </h3>
        {editableProfile && editingProfile ? (
          <p className="text-muted-foreground mt-0.5 text-xs">
            El correo no se puede modificar.
          </p>
        ) : null}
      </div>

      {editableProfile && editingProfile ? (
        <form onSubmit={saveProfile} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="sheet-name">Nombre completo *</Label>
            <Input
              id="sheet-name"
              value={profileDraft.name}
              onChange={(e) => {
                setProfileDraft((prev) => ({
                  ...prev,
                  name: e.target.value,
                }));
                setProfileError(null);
              }}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sheet-rut">RUT</Label>
              <Input
                id="sheet-rut"
                value={profileDraft.rut}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    rut: e.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sheet-phone">Teléfono</Label>
              <Input
                id="sheet-phone"
                type="tel"
                value={profileDraft.phone}
                onChange={(e) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    phone: e.target.value,
                  }))
                }
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sheet-email">Correo</Label>
            <Input id="sheet-email" value={user.email} disabled />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sheet-position">Cargo</Label>
            <Input
              id="sheet-position"
              value={profileDraft.position}
              onChange={(e) =>
                setProfileDraft((prev) => ({
                  ...prev,
                  position: e.target.value,
                }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sheet-institution">Institución</Label>
            <Input
              id="sheet-institution"
              value={profileDraft.institution}
              onChange={(e) =>
                setProfileDraft((prev) => ({
                  ...prev,
                  institution: e.target.value,
                }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sheet-unit">Unidad</Label>
            <Input
              id="sheet-unit"
              value={profileDraft.unit}
              onChange={(e) =>
                setProfileDraft((prev) => ({
                  ...prev,
                  unit: e.target.value,
                }))
              }
            />
          </div>

          {profileError ? (
            <p role="alert" className="text-destructive text-sm">
              {profileError}
            </p>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={savingProfile}
              onClick={cancelEditProfile}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!profileDirty || savingProfile}
            >
              {savingProfile ? "Guardando…" : "Guardar perfil"}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre" value={user.name} />
            <Field label="RUT" value={user.rut ?? "—"} />
            <Field label="Cargo" value={user.position ?? "—"} />
            <Field label="Institución" value={user.institution ?? "—"} />
            <Field label="Unidad" value={user.unit ?? "—"} />
            <Field label="Teléfono" value={user.phone ?? "—"} />
            <Field label="Correo" value={user.email} />
          </div>
          {editableProfile ? (
            <div className="flex justify-end pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setProfileDraft(profileFromUser(user));
                  setProfileError(null);
                  setEditingProfile(true);
                }}
              >
                Editar perfil
              </Button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
