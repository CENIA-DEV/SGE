import Link from "next/link";
import { cn } from "@/lib/utils";

const APP_VERSION = "1.0.0";

/** Tentative legal links (pages pending). */
const FOOTER_LINKS = [
  { label: "Términos del servicio", href: "/terminos-del-servicio" },
  { label: "Política de privacidad", href: "/politica-de-privacidad" },
];

type AppFooterProps = {
  className?: string;
};

/**
 * Product footer (gob.cl).
 * Fixed height `--app-footer-height` to align with the "Cerrar menú" edge.
 */
export function AppFooter({ className }: AppFooterProps) {
  return (
    <footer
      className={cn(
        "relative flex h-[var(--app-footer-height)] shrink-0 items-center bg-[var(--gob-primario-darken-4)] text-white",
        className,
      )}
    >
      <div className="gob-container flex w-full flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <p className="text-sm font-normal tracking-wide text-white/90">
          Versión {APP_VERSION}
        </p>
        <nav className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {FOOTER_LINKS.map((link, i) => (
            <div key={link.href} className="flex items-center gap-x-4">
              {i > 0 ? (
                <span className="text-white/30" aria-hidden>
                  ·
                </span>
              ) : null}
              <Link
                href={link.href}
                className="text-white/80 underline-offset-4 transition-colors hover:text-white hover:underline"
              >
                {link.label}
              </Link>
            </div>
          ))}
        </nav>
      </div>

      <div className="gob-container pointer-events-none absolute inset-x-0 bottom-0">
        <div className="flex h-1 w-14 overflow-hidden" aria-hidden>
          <span className="block h-full w-1/2 bg-[var(--gob-primario-base)]" />
          <span className="bg-institutional-red block h-full w-1/2" />
        </div>
      </div>
    </footer>
  );
}
