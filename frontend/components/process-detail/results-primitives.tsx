"use client";

import { HelpCircle, type ListOrdered } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** The «?» next to a column header: what it measures and on which scale. */
export function MetricHelp({
  label,
  what,
  scale,
}: {
  label: string;
  what: string;
  scale: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={`Qué mide ${label}`}
            className="text-muted-foreground hover:text-foreground ml-1 inline-flex align-middle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gob-focus)]"
          />
        }
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        <p className="font-medium">{label}</p>
        <p className="mt-1">{what}</p>
        <p className="mt-1.5 opacity-80">Escala: {scale}</p>
      </TooltipContent>
    </Tooltip>
  );
}

/** A raw score with a bar showing where it sits inside this run. */
export function ScoreCell({
  text,
  fill,
  color,
  rank,
}: {
  text: string;
  fill: number;
  color: string;
  rank: number;
}) {
  return (
    <div className="min-w-[4rem] space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-foreground text-sm tabular-nums">{text}</span>
        <span className="text-muted-foreground text-[11px] tabular-nums">
          {rank}°
        </span>
      </div>
      <div className="bg-muted/60 h-1 overflow-hidden rounded-full">
        <div
          className="h-full rounded-full"
          style={{
            width: `${Math.max(fill * 100, 2)}%`,
            backgroundColor: color,
          }}
        />
      </div>
    </div>
  );
}

export function SectionCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: typeof ListOrdered;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="border-border bg-card px-4 py-6 shadow-none xl:px-6">
      <div className="flex items-center gap-2">
        <Icon className="text-primary h-4 w-4" />
        <h3 className="text-foreground text-sm font-semibold">{title}</h3>
      </div>
      {description ? (
        <p className="text-muted-foreground mt-1 text-xs">{description}</p>
      ) : null}
      <div className="mt-4">{children}</div>
    </Card>
  );
}
