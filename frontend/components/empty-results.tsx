import Image from "next/image";
import { cn } from "@/lib/utils";

type EmptyResultsProps = {
  title?: string;
  description?: string;
  className?: string;
};

/**
 * Empty state Gob.cl — no search / filter results.
 */
export function EmptyResults({
  title = "No se han encontrado resultados",
  description,
  className,
}: EmptyResultsProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-6 py-16 text-center",
        className,
      )}
      role="status"
    >
      <Image
        src="/illustrations/empty-results-folder.png"
        alt=""
        width={280}
        height={228}
        className="h-auto w-[min(100%,11rem)] sm:w-[13rem]"
      />
      <p
        className="mt-6 text-[length:var(--gob-heading-s)] leading-[1.5] font-medium text-[var(--gob-primario-base)] sm:text-[length:var(--gob-heading-m)]"
        style={{ fontFamily: "var(--gob-font-slab)" }}
      >
        {title}
      </p>
      {description ? (
        <p className="text-muted-foreground mt-2 max-w-md text-sm leading-relaxed">
          {description}
        </p>
      ) : null}
    </div>
  );
}
