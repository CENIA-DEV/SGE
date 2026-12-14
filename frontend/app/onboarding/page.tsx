"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Info } from "lucide-react";
import { AuthCard } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { completeProfile, getMe, type CurrentUser } from "@/lib/api";
import { homePathForRole, toRole } from "@/lib/session";
import { toast } from "sonner";

export default function OnboardingPage() {
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [name, setName] = useState("");
  const [rut, setRut] = useState("");
  const [institution, setInstitution] = useState("");
  const [unit, setUnit] = useState("");
  const [position, setPosition] = useState("");
  const [phone, setPhone] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passwordInvalid, setPasswordInvalid] = useState(false);

  useEffect(() => {
    let active = true;
    getMe()
      .then((me) => {
        if (!active) return;
        if (!me) {
          router.replace("/");
          return;
        }
        if (!me.must_complete_profile) {
          router.replace(homePathForRole(toRole(me.role)));
          return;
        }
        setUser(me);
      })
      .finally(() => {
        if (active) setLoadingUser(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const canSubmit =
    Boolean(name.trim()) &&
    Boolean(currentPassword) &&
    Boolean(newPassword) &&
    Boolean(confirmPassword) &&
    !submitting;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setError(null);
    setPasswordInvalid(false);

    if (newPassword !== confirmPassword) {
      setError("Las contraseñas nuevas no coinciden.");
      return;
    }
    if (newPassword.length < 8) {
      setError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }

    setSubmitting(true);
    const result = await completeProfile({
      name: name.trim(),
      rut: rut.trim() || undefined,
      institution: institution.trim() || undefined,
      unit: unit.trim() || undefined,
      position: position.trim() || undefined,
      phone: phone.trim() || undefined,
      current_password: currentPassword,
      new_password: newPassword,
    });
    setSubmitting(false);

    if (!result.ok || !result.user) {
      if (result.error === "CURRENT_PASSWORD_INVALID") {
        setPasswordInvalid(true);
        setError("La contraseña temporal es incorrecta.");
      } else {
        setError(
          result.error ||
            "No pudimos completar tu perfil. Inténtalo nuevamente.",
        );
      }
      return;
    }

    toast.success("Perfil completado. ¡Bienvenido/a a SGE!");
    router.replace(homePathForRole(toRole(result.user.role)));
  };

  if (loadingUser) {
    return (
      <AuthCard title="Completa tu perfil" description="Cargando…" wide>
        <p className="text-muted-foreground text-sm">Preparando tu cuenta…</p>
      </AuthCard>
    );
  }

  if (!user) return null;

  const isEvaluator = toRole(user.role) === "evaluador";

  return (
    <AuthCard
      title="Completa tu perfil"
      description="Es tu primer acceso. Confirma tus datos personales y define una nueva contraseña."
      wide
    >
      <form onSubmit={onSubmit} className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="email">Correo institucional</Label>
          <Input id="email" type="email" value={user.email} disabled />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="name">Nombre completo *</Label>
          <Input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Rocío Espinoza Vera"
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="rut">RUT</Label>
            <Input
              id="rut"
              value={rut}
              onChange={(e) => setRut(e.target.value)}
              placeholder="12.345.678-9"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="phone">Teléfono</Label>
            <Input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+56 9 1234 5678"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="institution">Institución</Label>
          <Input
            id="institution"
            value={institution}
            onChange={(e) => setInstitution(e.target.value)}
            placeholder="Ej. Servicio de Desarrollo Social"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="unit">Unidad</Label>
            <Input
              id="unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="Ej. Unidad de Administración"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="position">Cargo</Label>
            <Input
              id="position"
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              placeholder="Ej. Evaluador/a"
            />
          </div>
        </div>

        <div className="border-border space-y-4 border-t pt-5">
          <div>
            <h2 className="text-foreground text-sm font-semibold">
              Nueva contraseña
            </h2>
            <p className="text-muted-foreground mt-0.5 text-xs">
              Debes reemplazar la contraseña temporal del correo.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="current-password">Contraseña temporal *</Label>
            <PasswordInput
              id="current-password"
              autoComplete="current-password"
              required
              value={currentPassword}
              aria-invalid={passwordInvalid}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                setPasswordInvalid(false);
                setError(null);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-password">Nueva contraseña *</Label>
            <PasswordInput
              id="new-password"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setError(null);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirm-password">
              Confirmar nueva contraseña *
            </Label>
            <PasswordInput
              id="confirm-password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setError(null);
              }}
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        ) : null}

        {isEvaluator ? (
          <div
            role="note"
            className="bg-info-muted text-foreground border-info/30 flex gap-3 rounded-lg border px-3.5 py-3 text-sm"
          >
            <Info className="text-info mt-0.5 size-4 shrink-0" aria-hidden />
            <p className="leading-relaxed">
              Confirma que tus datos estén correctos. Después solo podrás
              modificar tu teléfono; para cambiar cualquier otro dato deberás
              contactarte con un administrador.
            </p>
          </div>
        ) : null}

        <Button
          type="submit"
          disabled={!canSubmit}
          className="h-11 w-full cursor-pointer rounded-lg text-sm font-medium"
        >
          {submitting ? "Guardando…" : "Completar y continuar"}
        </Button>
      </form>
    </AuthCard>
  );
}
