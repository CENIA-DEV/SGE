"use client";

import { Mail } from "lucide-react";
import { toast } from "sonner";
import type { BulkCreateResult } from "@/lib/api";
import { EmailBulkUpload } from "@/components/email-bulk-upload";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Building blocks of the "add administrator" and "add evaluator" pages, which
// invite users by a single email or by a list of emails.

/** The single-email card of the "Individual" tab. */
export function InviteEmailCard({
  email,
  onEmailChange,
  required,
  disabled,
}: {
  email: string;
  onEmailChange: (email: string) => void;
  required?: boolean;
  disabled?: boolean;
}) {
  return (
    <Card className="border-border bg-card relative overflow-hidden p-6 shadow-none">
      <div className="bg-primary/80 absolute inset-x-0 top-0 h-0.5" />
      <div className="mb-5 flex items-center gap-2">
        <div className="bg-primary/10 text-primary flex h-8 w-8 items-center justify-center rounded-md">
          <Mail className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-foreground text-sm font-semibold">
            Correo institucional
          </h2>
          <p className="text-muted-foreground text-xs">
            Se enviarán credenciales temporales a este correo
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="correo">Correo institucional *</Label>
        <Input
          id="correo"
          type="email"
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder="nombre.apellido@ejemplo.com"
          required={required}
          disabled={disabled}
        />
      </div>
    </Card>
  );
}

/** The email-list card of the "Carga masiva" tab. */
export function InviteBulkCard({
  emails,
  onEmailsChange,
  disabled,
}: {
  emails: string[];
  onEmailsChange: (emails: string[]) => void;
  disabled?: boolean;
}) {
  return (
    <Card className="border-border bg-card relative overflow-hidden p-6 shadow-none">
      <div className="bg-primary/80 absolute inset-x-0 top-0 h-0.5" />
      <div className="mb-5">
        <h2 className="text-foreground text-sm font-semibold">
          Lista de correos
        </h2>
        <p className="text-muted-foreground mt-0.5 text-xs">
          Carga el archivo, revisa la lista y confirma el envío.
        </p>
      </div>
      <EmailBulkUpload
        emails={emails}
        onEmailsChange={onEmailsChange}
        disabled={disabled}
      />
    </Card>
  );
}

/**
 * Toasts how many users a bulk invite created and which emails failed.
 * `noun` is the singular role name ("administrador", "evaluador"); both
 * pluralize with "-es".
 */
export function toastBulkCreateResult(
  { created, failed }: BulkCreateResult,
  noun: string,
) {
  if (created.length > 0) {
    toast.success(
      `${created.length} ${noun}${created.length === 1 ? "" : "es"} agregado${created.length === 1 ? "" : "s"}`,
    );
  }
  if (failed.length > 0) {
    toast.warning(
      `${failed.length} no se pudo${failed.length === 1 ? "" : "ieron"} agregar`,
      {
        description: failed
          .slice(0, 3)
          .map((f) => `${f.email}: ${f.error}`)
          .join(" · "),
      },
    );
  }
}
