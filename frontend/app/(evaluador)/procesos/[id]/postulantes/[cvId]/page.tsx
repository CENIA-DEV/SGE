"use client";

import { useParams } from "next/navigation";
import { getMyEvaluationProcess } from "@/lib/api";
import { ApplicantProfileView } from "@/components/process-detail";

export default function ApplicantProfilePage() {
  const { id, cvId } = useParams<{ id: string; cvId: string }>();
  return (
    <ApplicantProfileView
      processId={id}
      cvId={cvId}
      loadProcess={getMyEvaluationProcess}
      processHref={`/procesos/${id}`}
    />
  );
}
