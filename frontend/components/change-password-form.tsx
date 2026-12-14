"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { changePassword } from "@/lib/api";

export function ChangePasswordDialog() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentInvalid, setCurrentInvalid] = useState(false);
  const [mismatch, setMismatch] = useState(false);

  const clearErrors = () => {
    setError(null);
    setCurrentInvalid(false);
    setMismatch(false);
  };

  const resetForm = () => {
    setCurrent("");
    setNext("");
    setConfirm("");
    setLoading(false);
    clearErrors();
  };

  const onOpenChange = (value: boolean) => {
    setOpen(value);
    if (!value) resetForm();
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearErrors();

    if (next !== confirm) {
      setMismatch(true);
      setError("Las contraseñas nuevas no coinciden.");
      return;
    }
    if (next.length < 8) {
      setError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }

    setLoading(true);
    const result = await changePassword(current, next);
    setLoading(false);

    if (!result.ok) {
      if (result.error === "CURRENT_PASSWORD_INVALID") {
        setCurrentInvalid(true);
        setError("La contraseña actual es incorrecta.");
      } else {
        setError(
          result.error ||
            "No pudimos actualizar la contraseña. Inténtalo nuevamente.",
        );
      }
      return;
    }

    toast.success("Contraseña actualizada correctamente.");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <div className="mt-4">
        <DialogTrigger
          render={<Button variant="outline">Cambiar contraseña</Button>}
        />
      </div>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cambiar contraseña</DialogTitle>
          <DialogDescription>
            Ingresa tu contraseña actual y define una nueva.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="current-password">Contraseña actual</Label>
            <PasswordInput
              id="current-password"
              autoComplete="current-password"
              required
              value={current}
              aria-invalid={currentInvalid}
              onChange={(e) => {
                setCurrent(e.target.value);
                clearErrors();
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-password">Nueva contraseña</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              value={next}
              aria-invalid={mismatch}
              onChange={(e) => {
                setNext(e.target.value);
                clearErrors();
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirm-password">Confirmar nueva contraseña</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              required
              value={confirm}
              aria-invalid={mismatch}
              onChange={(e) => {
                setConfirm(e.target.value);
                clearErrors();
              }}
            />
          </div>

          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}

          <DialogFooter className="pt-2">
            <DialogClose
              render={
                <Button type="button" variant="ghost">
                  Cancelar
                </Button>
              }
            />
            <Button type="submit" disabled={loading}>
              {loading ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
