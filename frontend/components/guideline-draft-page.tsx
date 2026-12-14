"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  GuidelineEditor,
  type GuidelineMeta,
} from "@/components/guideline-editor";
import { getGuideline, type GuidelineDetail } from "@/lib/api";
import { parseProcessLink, type GuidelineDraft } from "@/lib/guideline-draft";

export function GuidelineDraftPage({
  listHref,
  listLabel,
  processHref,
}: {
  listHref: string;
  listLabel: string;
  processHref: (id: string) => string;
}) {
  const params = useParams<{ id: string }>();
  const id = String(params.id ?? "");
  const searchParams = useSearchParams();
  const [detail, setDetail] = useState<GuidelineDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const processLink = parseProcessLink(searchParams);

  useEffect(() => {
    let cancelled = false;
    getGuideline(id)
      .then((result) => {
        if (cancelled) return;
        setDetail(result);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoading(false);
        toast.error("No se pudo cargar la pauta.");
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="text-muted-foreground flex items-center justify-center gap-2 p-12 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando pauta…
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="text-muted-foreground p-12 text-center text-sm">
        No encontramos esta pauta.{" "}
        <Link href={listHref} className="gob-link">
          Volver
        </Link>
      </div>
    );
  }

  const draft: GuidelineDraft = {
    id: detail.id,
    name: detail.name,
    factors: detail.factors,
  };
  const meta: GuidelineMeta = {
    createdAt: detail.created_at,
    updatedAt: detail.updated_at,
    createdById: detail.created_by_id,
    createdByName: detail.created_by_name,
    evaluationProcessCount: detail.evaluation_process_count,
    usedForEvaluation: detail.used_for_evaluation,
    hasSystemVersion: detail.has_system_version,
    canEdit: detail.can_edit,
    canDelete: detail.can_delete,
  };

  return (
    <GuidelineEditor
      key={draft.id}
      initial={draft}
      meta={meta}
      listHref={listHref}
      listLabel={listLabel}
      processHref={processHref}
      processLink={processLink}
    />
  );
}
