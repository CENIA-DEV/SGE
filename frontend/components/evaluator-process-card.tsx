"use client";

import Link from "next/link";
import { Calendar, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { formatDateTime } from "@/lib/session";

/** Card unificada de procesos (panel + biblioteca). Pie: fecha + postulantes. */
export function EvaluatorProcessCard({
  href,
  code,
  title,
  description,
  status,
  createdAt,
  applicantCount,
  evaluating = false,
}: {
  href: string;
  code: string;
  title: string;
  description?: string | null;
  status: string;
  createdAt: string;
  applicantCount: number;
  evaluating?: boolean;
}) {
  return (
    <Link href={href} className="group">
      <Card className="border-border bg-card gob-card-lift gob-card-lift-hover hover:border-primary/40 relative flex h-full flex-col gap-4 overflow-hidden p-5">
        <div className="bg-primary/80 absolute inset-x-0 top-0 h-0.5" />
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <p className="text-muted-foreground min-w-0 truncate text-[11px] font-medium tracking-wider uppercase">
              {code}
            </p>
            <StatusBadge status={status} evaluating={evaluating} />
          </div>
          <h3 className="text-foreground group-hover:text-primary mt-1 truncate text-base font-semibold">
            {title}
          </h3>
        </div>

        <p className="text-muted-foreground line-clamp-2 text-sm">
          {description || "Sin perfil definido"}
        </p>

        <div className="border-border text-muted-foreground mt-auto flex items-center justify-between gap-3 border-t pt-3 text-xs">
          <div className="flex min-w-0 items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Creado el: {formatDateTime(createdAt)}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Users className="h-3.5 w-3.5" />
            <span className="text-foreground font-medium">
              {applicantCount}
            </span>{" "}
            postulantes
          </div>
        </div>
      </Card>
    </Link>
  );
}
