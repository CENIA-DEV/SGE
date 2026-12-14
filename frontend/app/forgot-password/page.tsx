"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Mail } from "lucide-react";
import { toast } from "sonner";
import { AuthCard } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPassword } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      await forgotPassword(email);
    } catch {
      setLoading(false);
      toast.error("No pudimos procesar la solicitud. Inténtalo nuevamente.");
      return;
    }

    setLoading(false);
    setSent(true);
  };

  return (
    <AuthCard
      title="Recuperar contraseña"
      description="Ingresa tu correo institucional y te enviaremos un enlace para restablecer tu contraseña."
      footer={
        <Link
          href="/login"
          className="gob-link-primary inline-flex items-center gap-1.5 text-sm font-medium"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a iniciar sesión
        </Link>
      }
    >
      {sent ? (
        <p className="text-muted-foreground text-sm leading-relaxed">
          Si el correo está registrado, recibirás un enlace para restablecer tu
          contraseña en los próximos minutos. Revisa también tu carpeta de spam.
        </p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="email">Correo</Label>
            <div className="relative">
              <Mail className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2" />
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="border-border/80 bg-surface/80 focus-visible:ring-primary/30 h-11 rounded-lg pl-10 transition-shadow"
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="h-11 w-full cursor-pointer rounded-lg text-sm font-medium"
          >
            {loading ? "Enviando…" : "Enviar enlace"}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
