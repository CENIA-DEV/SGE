"use client";

import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { GuidelineEditor } from "@/components/guideline-editor";
import {
  useEvaluationRun,
  type PendingGuidelineDraft,
} from "@/components/evaluation-run-provider";
import { parseProcessLink, type GuidelineDraft } from "@/lib/guideline-draft";

export function GuidelineNewPage({
  listHref,
  listLabel,
  processHref,
}: {
  listHref: string;
  listLabel: string;
  processHref: (id: string) => string;
}) {
  const searchParams = useSearchParams();
  const { pendingGuideline, pendingGuidelineReady } = useEvaluationRun();
  // Latched on first render so clearing the pending draft never unmounts a
  // live editor. `save()` drops the draft once the guideline is stored, and
  // without this the editor vanished mid-save — leaving the user on "No hay
  // ninguna pauta en edición" with no way back if the request that follows
  // failed.
  const [latched, setLatched] = useState<PendingGuidelineDraft | null>(null);
  if (pendingGuideline && pendingGuideline !== latched) {
    setLatched(pendingGuideline);
  }
  const active = pendingGuideline ?? latched;

  // The draft is restored from sessionStorage after mount, so "no draft" is
  // only true once that read has happened — otherwise a reload of this page
  // flashes the empty state over a draft it is about to recover.
  if (!pendingGuidelineReady && !active) {
    return (
      <div className="text-muted-foreground flex items-center justify-center gap-2 p-12 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando pauta…
      </div>
    );
  }

  if (!active) {
    return (
      <div className="text-muted-foreground p-12 text-center text-sm">
        No hay ninguna pauta en edición.{" "}
        <Link href={listHref} className="gob-link">
          Volver
        </Link>
      </div>
    );
  }

  // The query string wins; the draft's own copy is the fallback for entries
  // that lost it (e.g. a copy made from the system-version dialog).
  const processLink = parseProcessLink(searchParams) ?? active.linkToProcess;

  const draft: GuidelineDraft = active.draft;
  const meta = null;

  return (
    <GuidelineEditor
      initial={draft}
      meta={meta}
      listHref={listHref}
      listLabel={listLabel}
      processHref={processHref}
      processLink={processLink}
    />
  );
}
