"use client";

import { getMyEvaluationProcess } from "@/lib/api";
import { ProcessDetailPage } from "@/components/process-detail";

export default function EvaluatorProcessDetailPage() {
  return (
    <ProcessDetailPage
      fetchProcess={getMyEvaluationProcess}
      listHref="/procesos"
    />
  );
}
