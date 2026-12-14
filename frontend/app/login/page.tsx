"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Lock, Mail } from "lucide-react";
import { AppFooter } from "@/components/app-footer";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { getMe, login } from "@/lib/api";
import { homePathForRole, toRole } from "@/lib/session";

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const result = await login(email, password);

    if (!result.ok) {
      setLoading(false);
      setError("Credenciales inválidas. Revisa tu correo y contraseña.");
      return;
    }

    const me = await getMe();
    setLoading(false);
    if (me?.must_complete_profile) {
      router.push("/onboarding");
      return;
    }
    router.push(homePathForRole(toRole(me?.role)));
  };

  return (
    <div className="bg-surface relative flex min-h-svh flex-col">
      <div className="gov-stripe absolute inset-x-0 top-0 z-20 h-1" />

      <div className="relative grid min-h-0 flex-1 lg:grid-cols-2">
        <aside className="login-panel-enter bg-primary text-primary-foreground relative hidden overflow-hidden lg:flex lg:flex-col">
          <div className="relative z-10 flex h-full flex-col py-16 pr-12 pl-[max(var(--gob-gutter-desktop),calc((100vw-var(--gob-max-desktop))/2+var(--gob-gutter-desktop)))] xl:pr-16">
            <div className="flex min-h-0 flex-1 flex-col justify-center">
              <div className="max-w-lg space-y-5">
                <h1 className="text-[length:var(--gob-heading-l)] leading-[1.5] font-medium tracking-tight xl:text-[length:var(--gob-heading-xl)] xl:font-bold">
                  Evaluación curricular para procesos de selección.
                </h1>
                <p className="max-w-md text-[length:var(--gob-body-s)] leading-[1.5] text-white/75 xl:text-[length:var(--gob-body-m)]">
                  Plataforma para la revisión, filtrado y evaluación de
                  postulaciones.
                </p>
                <div className="h-1 w-16 rounded-full bg-white/30" />
              </div>
            </div>

            <Link
              href="/"
              className="inline-flex w-fit shrink-0 items-center gap-1.5 text-sm font-medium text-white/70 transition-colors hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver al inicio
            </Link>
          </div>
        </aside>

        <section className="relative flex flex-col justify-center px-6 py-16 sm:px-10 lg:px-16">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,oklch(0.36_0.13_262_/_0.06),transparent_55%)]" />

          <div className="login-form-enter relative mx-auto w-full max-w-[400px]">
            <div className="mb-10 flex items-center justify-between gap-3 lg:hidden">
              <Link href="/" className="flex items-center gap-3">
                <BrandLogo size={36} priority />
                <div>
                  <p className="text-foreground text-sm font-semibold">SGE</p>
                  <p className="text-muted-foreground text-xs">
                    Sistema de Gestión de Evaluaciones
                  </p>
                </div>
              </Link>
            </div>

            <div className="border-border/80 bg-card/90 rounded-2xl border p-7 shadow-[0_20px_50px_-28px_rgba(30,50,100,0.35)] backdrop-blur-sm sm:p-8">
              <div className="mb-7">
                <h2 className="text-foreground text-2xl font-semibold tracking-tight">
                  Iniciar sesión
                </h2>
              </div>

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
                      aria-invalid={!!error}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setError(null);
                      }}
                      className="border-border/80 bg-surface/80 focus-visible:ring-primary/30 h-11 rounded-lg pl-10 transition-shadow"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Contraseña</Label>
                    <Link
                      href="/forgot-password"
                      className="gob-link-primary cursor-pointer text-xs font-medium"
                    >
                      ¿Olvidaste tu contraseña?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 z-10 h-4 w-4 -translate-y-1/2" />
                    <PasswordInput
                      id="password"
                      required
                      value={password}
                      aria-invalid={!!error}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setError(null);
                      }}
                      className="border-border/80 bg-surface/80 focus-visible:ring-primary/30 h-11 rounded-lg pl-10 transition-shadow"
                    />
                  </div>
                </div>

                {error ? (
                  <p
                    role="alert"
                    className="text-destructive text-sm font-medium"
                  >
                    {error}
                  </p>
                ) : null}

                <Button
                  type="submit"
                  disabled={loading}
                  className="group h-11 w-full cursor-pointer gap-2 rounded-lg text-sm font-medium"
                >
                  {loading ? (
                    "Ingresando…"
                  ) : (
                    <>
                      Ingresar
                      <ArrowRight className="login-arrow-nudge h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>
            </div>
          </div>
        </section>
      </div>

      <AppFooter className="mt-auto shrink-0" />
    </div>
  );
}
