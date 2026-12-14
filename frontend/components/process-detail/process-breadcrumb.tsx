import Link from "next/link";
import { ChevronRight } from "lucide-react";

export function ProcessBreadcrumb({
  code,
  listHref = "/procesos",
  listLabel = "Procesos de evaluación",
}: {
  code: string;
  listHref?: string;
  listLabel?: string;
}) {
  return (
    <div className="text-muted-foreground mb-4 flex items-center gap-1 text-xs">
      <Link href={listHref} className="gob-link">
        {listLabel}
      </Link>
      <ChevronRight className="h-3.5 w-3.5" />
      <span className="text-foreground">{code}</span>
    </div>
  );
}
