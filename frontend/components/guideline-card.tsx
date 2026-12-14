"use client";

import Link from "next/link";
import { Target, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { Guideline } from "@/lib/api";
import { formatDateTime, withSelfSuffix } from "@/lib/session";
import { guidelineCode } from "@/lib/guideline-draft";

export function GuidelineCard({
  guideline,
  href,
  onDeleteClick,
  canDelete = false,
  currentUserId,
}: {
  guideline: Guideline;
  href: string;
  onDeleteClick?: (guideline: Guideline) => void;
  canDelete?: boolean;
  currentUserId?: string | null;
}) {
  const hasProcesses = guideline.evaluation_process_count > 0;
  const creatorLabel = guideline.created_by_name
    ? withSelfSuffix(
        guideline.created_by_name,
        guideline.created_by_id,
        currentUserId,
      )
    : "Plantilla del sistema";

  return (
    <Link href={href} className="group">
      <Card className="border-border bg-card gob-card-lift gob-card-lift-hover hover:border-primary/40 relative flex h-full flex-col gap-4 overflow-hidden p-5">
        <div className="bg-primary/80 absolute inset-x-0 top-0 h-0.5" />
        <div className="min-w-0">
          <p className="text-muted-foreground truncate text-[11px] font-medium tracking-wider uppercase">
            {guidelineCode(guideline.id)}
          </p>
          <h3 className="text-foreground group-hover:text-primary mt-1 truncate text-base font-semibold">
            {guideline.name}
          </h3>
          <div className="text-muted-foreground mt-1 space-y-0.5 text-xs">
            <p className="truncate">
              <span className="font-medium">Creado por:</span> {creatorLabel}
            </p>
            <p className="truncate">
              <span className="font-medium">Fecha de creación:</span>{" "}
              {formatDateTime(guideline.created_at)}
            </p>
            <p className="truncate">
              <span className="font-medium">Última modificación:</span>{" "}
              {formatDateTime(guideline.updated_at)}
            </p>
          </div>
        </div>

        <div className="border-border text-muted-foreground mt-auto flex items-center justify-between gap-2 border-t pt-3 text-xs">
          <span className="flex items-center gap-1.5">
            <Target className="h-3.5 w-3.5 shrink-0" />
            Puntaje máximo:{" "}
            <span className="text-foreground font-medium">
              {guideline.score}
            </span>
          </span>
          {onDeleteClick && canDelete ? (
            <div className="flex items-center gap-1.5">
              {hasProcesses ? (
                <Badge variant="outline" className="text-[10px]">
                  Con procesos asociados
                </Badge>
              ) : null}
              <TooltipProvider delay={300}>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:bg-destructive/10 h-7 w-7"
                        disabled={hasProcesses}
                        aria-label="Eliminar pauta"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onDeleteClick(guideline);
                        }}
                      />
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </TooltipTrigger>
                  <TooltipContent>Eliminar pauta</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          ) : null}
        </div>
      </Card>
    </Link>
  );
}
