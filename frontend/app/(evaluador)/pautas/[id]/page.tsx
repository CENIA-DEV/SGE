"use client";

import { GuidelineDraftPage } from "@/components/guideline-draft-page";

export default function EvaluatorGuidelineEditorPage() {
  return (
    <GuidelineDraftPage
      listHref="/pautas"
      listLabel="Pautas de evaluación"
      processHref={(id) => `/procesos/${id}`}
    />
  );
}
