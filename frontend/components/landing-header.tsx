"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Session summary the landing needs to swap the login call to action. */
export type LandingUser = {
  name: string;
  initials: string;
  role: string;
  /** Where this user resumes work: their panel, or onboarding if pending. */
  panelHref: string;
  panelLabel: string;
};

/**
 * Landing navbar. Starts transparent so it blends into the hero banner, and
 * turns into a solid, blurred bar once the user scrolls. No theme toggle here:
 * that control only lives inside the authenticated platform.
 */
export function LandingHeader({ user }: { user?: LandingUser | null }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-1 z-40 border-b transition-[background-color,border-color,box-shadow,backdrop-filter] duration-300",
        scrolled
          ? "border-border/70 bg-background/80 gob-elevation-1 backdrop-blur-md"
          : "border-transparent bg-transparent",
      )}
    >
      <div className="gob-container flex h-16 w-full items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3">
          <BrandLogo size={36} priority transparent />
          <div className="leading-tight">
            <p className="text-foreground text-base font-semibold tracking-tight">
              SGE
            </p>
            <p className="text-muted-foreground hidden text-xs sm:block">
              Sistema de Gestión de Evaluaciones
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-6">
          <nav className="text-muted-foreground hidden items-center gap-8 text-sm font-medium md:flex">
            <a
              href="#capacidades"
              className="hover:text-foreground transition-colors"
            >
              Qué permite
            </a>
            <a
              href="#beneficios"
              className="hover:text-foreground transition-colors"
            >
              Beneficios
            </a>
          </nav>

          {user ? (
            <Link
              href={user.panelHref}
              title={`${user.name} · ${user.role}`}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "group h-9 gap-2 rounded-lg pr-3 pl-1.5 text-sm",
              )}
            >
              <span className="bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold">
                {user.initials}
              </span>
              {user.panelLabel}
              <ArrowRight className="login-arrow-nudge h-3.5 w-3.5" />
            </Link>
          ) : (
            <Link
              href="/login"
              className={cn(
                buttonVariants(),
                "group h-9 gap-1.5 rounded-lg px-4 text-sm",
              )}
            >
              Iniciar sesión
              <ArrowRight className="login-arrow-nudge h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
