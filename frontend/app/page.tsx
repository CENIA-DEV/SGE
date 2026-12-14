import {
  ClipboardCheck,
  Handshake,
  Scale,
  Sparkles,
  Timer,
  Waypoints,
} from "lucide-react";
import { AppFooter } from "@/components/app-footer";
import { HeroIllustration } from "@/components/hero-illustration";
import { LandingHeader, type LandingUser } from "@/components/landing-header";
import { PartnerLogos } from "@/components/partner-logos";
import { RevealOnScroll } from "@/components/reveal-on-scroll";
import { buttonVariants } from "@/components/ui/button";
import {
  homePathForRole,
  initialsFromName,
  roleLabel,
  toRole,
} from "@/lib/session";
import { getCurrentUser } from "@/lib/session-server";
import { cn } from "@/lib/utils";

const CAPABILITIES = [
  {
    icon: Sparkles,
    title: "Automatiza la evaluación curricular",
    body: "Centraliza pautas, puntajes y resultados en un solo lugar, para que la revisión deje de depender de planillas sueltas y procesos manuales.",
  },
  {
    icon: Handshake,
    title: "Acompaña a tu equipo en la selección",
    body: "Guía a evaluadores y responsables con un flujo claro: todos trabajan con la misma información y los mismos criterios.",
  },
  {
    icon: Scale,
    title: "Estandariza criterios y decisiones",
    body: "Define secciones, pesos y reglas de evaluación para comparar postulaciones de forma objetiva y consistente.",
  },
] as const;

const BENEFITS = [
  {
    icon: Timer,
    title: "Procesos de selección más ágiles",
    body: "Reduce el tiempo entre la recepción de postulaciones y la lista corta, sin perder rigor en la evaluación.",
  },
  {
    icon: ClipboardCheck,
    title: "Menos subjetividad, más evidencia",
    body: "Cada calificación queda registrada y comparable, facilitando la revisión interna y la rendición de cuentas.",
  },
  {
    icon: Waypoints,
    title: "Más claridad de punta a punta",
    body: "Desde la configuración del proceso hasta el ranking final, SGE ordena el trabajo y facilita decidir con confianza.",
  },
] as const;

async function landingUser(): Promise<LandingUser | null> {
  const currentUser = await getCurrentUser();
  if (!currentUser) return null;

  const role = toRole(currentUser.role);
  return {
    name: currentUser.name,
    initials: initialsFromName(currentUser.name),
    role: roleLabel(role),
    // Skipping the panel avoids a bounce: its layout would send them here.
    panelHref: currentUser.must_complete_profile
      ? "/onboarding"
      : homePathForRole(role),
    panelLabel: currentUser.must_complete_profile
      ? "Completar perfil"
      : role === "admin"
        ? "Volver a administración"
        : "Volver al panel",
  };
}

export default async function LandingPage() {
  const user = await landingUser();

  return (
    <div className="bg-background text-foreground page-enter flex min-h-svh flex-col">
      <div className="gov-stripe fixed inset-x-0 top-0 z-50 h-1" />

      <LandingHeader user={user} />

      <main className="flex-1">
        {/* Hero — fills the first viewport on any screen size */}
        <section className="relative flex min-h-svh flex-col overflow-hidden">
          <div className="pointer-events-none absolute inset-0">
            <div className="bg-primary/10 absolute -top-32 -left-24 h-96 w-96 rounded-full blur-3xl" />
            <div className="bg-institutional-red/10 absolute -right-24 -bottom-24 h-96 w-96 rounded-full blur-3xl" />
          </div>

          <div className="gob-container relative grid w-full flex-1 items-center gap-10 py-28 sm:gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-24 xl:gap-20">
            <RevealOnScroll immediate className="max-w-2xl xl:max-w-3xl">
              <h1 className="text-foreground text-[length:var(--gob-heading-l)] leading-[1.15] font-bold tracking-tight text-balance lg:text-[length:var(--gob-heading-xl)] xl:text-[clamp(3rem,2.4vw+1.5rem,3.75rem)]">
                Automatiza y simplifica la evaluación curricular de tus procesos
                de selección.
              </h1>

              <p className="text-muted-foreground mt-6 max-w-xl text-[length:var(--gob-body-s)] leading-relaxed lg:text-[length:var(--gob-body-m)] xl:max-w-2xl">
                SGE acompaña a tu equipo para evaluar postulaciones con
                criterios claros, reducir el trabajo manual y tomar decisiones
                más ágiles y consistentes.
              </p>

              <div className="mt-9">
                <a
                  href="#beneficios"
                  className={cn(
                    buttonVariants({ variant: "outline" }),
                    "h-11 rounded-lg px-6 text-sm",
                  )}
                >
                  Ver beneficios
                </a>
              </div>
            </RevealOnScroll>

            <RevealOnScroll
              immediate
              delayMs={120}
              className="relative mx-auto flex w-full max-w-[min(28rem,52svh)] justify-center lg:mx-0 lg:max-w-[min(36rem,56svh)] lg:justify-self-end xl:max-w-[min(40rem,58svh)]"
            >
              <HeroIllustration className="h-auto w-full" />
            </RevealOnScroll>
          </div>
        </section>

        {/* Qué permite */}
        <section
          id="capacidades"
          className="bg-surface border-border/70 scroll-mt-20 border-y"
        >
          <div className="gob-container w-full py-20 lg:py-24 xl:py-28">
            <RevealOnScroll className="max-w-2xl xl:max-w-3xl">
              <p className="text-institutional-red text-sm font-semibold tracking-wide uppercase">
                Qué permite SGE
              </p>
              <h2 className="text-foreground mt-3 text-[length:var(--gob-heading-m)] font-bold tracking-tight lg:text-[length:var(--gob-heading-l)]">
                Una plataforma pensada para acompañar la selección, no solo para
                registrar puntajes.
              </h2>
            </RevealOnScroll>

            <div className="mt-12 grid gap-6 md:grid-cols-3 xl:mt-14 xl:gap-8">
              {CAPABILITIES.map(({ icon: Icon, title, body }, i) => (
                <RevealOnScroll key={title} delayMs={i * 90}>
                  <div className="border-border bg-card gob-card-lift gob-card-lift-hover relative flex h-full flex-col rounded-2xl border p-6 xl:p-8">
                    <span className="bg-primary/10 text-primary flex size-11 items-center justify-center rounded-xl">
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="text-foreground mt-5 text-lg font-semibold">
                      {title}
                    </h3>
                    <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                      {body}
                    </p>
                  </div>
                </RevealOnScroll>
              ))}
            </div>
          </div>
        </section>

        {/* Beneficios */}
        <section id="beneficios" className="scroll-mt-20">
          <div className="gob-container w-full py-20 lg:py-24 xl:py-28">
            <RevealOnScroll className="max-w-3xl xl:max-w-4xl">
              <p className="text-institutional-red text-sm font-semibold tracking-wide uppercase">
                Beneficios
              </p>
              <h2 className="text-foreground mt-3 text-[length:var(--gob-heading-m)] font-bold tracking-tight lg:text-[length:var(--gob-heading-l)]">
                Procesos de selección más fáciles, claros y confiables.
              </h2>
              <p className="text-muted-foreground mt-4 text-[length:var(--gob-body-s)] leading-relaxed">
                Al ordenar la evaluación curricular y acompañar a quienes
                revisan, SGE ayuda a avanzar más rápido sin sacrificar la
                calidad de la decisión.
              </p>
            </RevealOnScroll>

            <div className="mt-12 grid gap-6 md:grid-cols-3 xl:mt-14 xl:gap-8">
              {BENEFITS.map(({ icon: Icon, title, body }, i) => (
                <RevealOnScroll key={title} delayMs={i * 90}>
                  <div className="border-border bg-card flex h-full flex-col rounded-2xl border p-6 xl:p-8">
                    <span className="bg-institutional-red/10 text-institutional-red flex size-11 items-center justify-center rounded-xl">
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="text-foreground mt-5 text-lg font-semibold">
                      {title}
                    </h3>
                    <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                      {body}
                    </p>
                  </div>
                </RevealOnScroll>
              ))}
            </div>
          </div>
        </section>

        {/* Partners */}
        <section className="bg-background border-border/70 border-t">
          <div className="gob-container w-full py-20 xl:py-24">
            <RevealOnScroll>
              <PartnerLogos />
            </RevealOnScroll>
          </div>
        </section>
      </main>

      <AppFooter className="shrink-0" />
    </div>
  );
}
