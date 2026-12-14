import Link from "next/link";
import { AppFooter } from "@/components/app-footer";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/session-server";
import { cn } from "@/lib/utils";

export default async function NotFound() {
  const currentUser = await getCurrentUser();
  const loggedIn = !!currentUser;

  return (
    <div className="bg-surface relative flex min-h-svh flex-col">
      <div className="gov-stripe absolute inset-x-0 top-0 z-20 h-1" />

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
        <div className="flex max-w-lg flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- local SVG */}
          <img
            src="/illustrations/404-page-not-found.svg"
            alt=""
            width={860}
            height={571}
            decoding="async"
            fetchPriority="high"
            className="h-auto w-[min(100%,18rem)] sm:w-[22rem]"
          />

          <h1
            className="mt-8 text-[length:var(--gob-heading-s)] leading-[1.5] font-medium text-[var(--gob-primario-base)] sm:text-[length:var(--gob-heading-m)]"
            style={{ fontFamily: "var(--gob-font-slab)" }}
          >
            404 página no encontrada
          </h1>
          <p className="text-muted-foreground mt-3 max-w-sm text-sm leading-relaxed">
            {loggedIn
              ? "La página que buscas no existe o fue movida. Revisa la dirección o vuelve al panel del evaluador."
              : "La página que buscas no existe o fue movida. Revisa la dirección e intenta nuevamente."}
          </p>

          {loggedIn ? (
            <Link href="/panel" className={cn(buttonVariants(), "mt-8")}>
              Volver al panel
            </Link>
          ) : null}
        </div>
      </main>

      <AppFooter />
    </div>
  );
}
