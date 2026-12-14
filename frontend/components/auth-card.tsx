import type { ReactNode } from "react";
import { AppFooter } from "@/components/app-footer";
import { BrandLogo } from "@/components/brand-logo";

/** Branded, centered card layout shared by the auth pages (forgot/reset). */
export function AuthCard({
  title,
  description,
  children,
  footer,
  wide = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Wider card for multi-field flows like onboarding. */
  wide?: boolean;
}) {
  return (
    <div className="bg-surface relative flex min-h-svh flex-col">
      <div className="gov-stripe absolute inset-x-0 top-0 z-20 h-1" />

      <main className="relative flex flex-1 flex-col justify-center px-6 py-16">
        <div
          className={
            wide ? "mx-auto w-full max-w-xl" : "mx-auto w-full max-w-[400px]"
          }
        >
          <div className="mb-8 flex items-center gap-3">
            <BrandLogo size={40} />
            <div>
              <p className="text-foreground text-sm font-semibold">SGE</p>
              <p className="text-muted-foreground text-xs">
                Sistema de Gestión de Evaluaciones
              </p>
            </div>
          </div>

          <div className="border-border/80 bg-card/90 rounded-2xl border p-7 shadow-[0_20px_50px_-28px_rgba(30,50,100,0.35)] backdrop-blur-sm sm:p-8">
            <div className="mb-7">
              <h1 className="text-foreground text-2xl font-semibold tracking-tight">
                {title}
              </h1>
              {description ? (
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  {description}
                </p>
              ) : null}
            </div>

            {children}
          </div>

          {footer ? <div className="mt-6 text-center">{footer}</div> : null}
        </div>
      </main>

      <AppFooter className="mt-auto shrink-0" />
    </div>
  );
}
