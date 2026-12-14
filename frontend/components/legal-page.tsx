import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppFooter } from "@/components/app-footer";
import { BrandLogo } from "@/components/brand-logo";

type LegalSection = {
  heading: string;
  body: string;
};

type LegalPageProps = {
  title: string;
  updatedAt: string;
  intro: string;
  sections: LegalSection[];
};

/** Shared layout for public legal pages (placeholder content). */
export function LegalPage({
  title,
  updatedAt,
  intro,
  sections,
}: LegalPageProps) {
  return (
    <div className="bg-background text-foreground flex min-h-svh flex-col">
      <div className="gov-stripe fixed inset-x-0 top-0 z-50 h-1" />

      <header className="border-border/70 bg-background/90 sticky top-1 z-40 border-b backdrop-blur-md">
        <div className="gob-container flex h-16 w-full items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3">
            <BrandLogo size={36} />
            <div className="leading-tight">
              <p className="text-foreground text-base font-semibold tracking-tight">
                SGE
              </p>
              <p className="text-muted-foreground hidden text-xs sm:block">
                Sistema de Gestión de Evaluaciones
              </p>
            </div>
          </Link>
          <Link href="/" className="gob-link-back text-sm">
            <ArrowLeft className="h-4 w-4" />
            Volver al inicio
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <div className="gob-container w-full py-16 lg:py-20">
          <div className="mx-auto max-w-3xl">
            <p className="text-institutional-red text-sm font-semibold tracking-wide uppercase">
              Legal
            </p>
            <h1 className="text-foreground mt-3 text-[length:var(--gob-heading-l)] font-bold tracking-tight">
              {title}
            </h1>
            <p className="text-muted-foreground mt-3 text-sm">
              Última actualización: {updatedAt}
            </p>

            <div className="border-warning/40 bg-warning-muted mt-6 rounded-lg border px-4 py-3 text-sm">
              <span className="text-foreground font-medium">
                Contenido tentativo.
              </span>{" "}
              <span className="text-muted-foreground">
                Este texto es un borrador de ejemplo y no constituye la versión
                definitiva del documento.
              </span>
            </div>

            <p className="text-muted-foreground mt-8 leading-relaxed">
              {intro}
            </p>

            <div className="mt-8 space-y-8">
              {sections.map((section, i) => (
                <section key={section.heading}>
                  <h2 className="text-foreground text-lg font-semibold">
                    {i + 1}. {section.heading}
                  </h2>
                  <p className="text-muted-foreground mt-2 leading-relaxed">
                    {section.body}
                  </p>
                </section>
              ))}
            </div>
          </div>
        </div>
      </main>

      <AppFooter className="shrink-0" />
    </div>
  );
}
