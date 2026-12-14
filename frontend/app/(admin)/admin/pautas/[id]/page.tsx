"use client";

import { GuidelineDraftPage } from "@/components/guideline-draft-page";

export default function AdminGuidelineEditorPage() {
  return (
    <GuidelineDraftPage
      listHref="/admin/pautas"
      listLabel="Pautas de evaluación"
      processHref={(id) => `/admin/procesos/${id}`}
    />
  );
}
