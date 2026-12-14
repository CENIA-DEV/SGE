"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserRound } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Opens an applicant's CV under the current process route, so it stays in the
 * admin or evaluator scope the viewer came from.
 */
export function ViewProfileLink({ cvId }: { cvId: number | string }) {
  const pathname = usePathname().replace(/\/$/, "");
  return (
    <Link
      href={`${pathname}/postulantes/${encodeURIComponent(String(cvId))}`}
      aria-label="Ver perfil"
      title="Ver perfil"
      className={cn(
        buttonVariants({ variant: "outline", size: "sm" }),
        "gap-1.5 whitespace-nowrap",
      )}
    >
      <UserRound className="h-3.5 w-3.5" />
      {/* Icon-only below xl so the results tables fit without scrolling. */}
      <span className="hidden xl:inline">Ver perfil</span>
    </Link>
  );
}
