"use client";

import { adminGetEvaluationProcess } from "@/lib/api";
import { ProcessDetailPage } from "@/components/process-detail";

export default function AdminProcessDetailPage() {
  return (
    <ProcessDetailPage
      fetchProcess={adminGetEvaluationProcess}
      listHref="/admin/procesos"
      listLabel="Procesos y resultados"
      isAdmin
    />
  );
}
