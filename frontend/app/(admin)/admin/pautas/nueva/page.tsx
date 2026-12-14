"use client";

import { GuidelineNewPage } from "@/components/guideline-new-page";

export default function AdminGuidelineNewPage() {
  return (
    <GuidelineNewPage
      listHref="/admin/pautas"
      listLabel="Pautas de evaluación"
      processHref={(id) => `/admin/procesos/${id}`}
    />
  );
}
