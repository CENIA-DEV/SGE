"use client";

import { GuidelineNewPage } from "@/components/guideline-new-page";

export default function EvaluatorGuidelineNewPage() {
  return (
    <GuidelineNewPage
      listHref="/pautas"
      listLabel="Pautas de evaluación"
      processHref={(id) => `/procesos/${id}`}
    />
  );
}
