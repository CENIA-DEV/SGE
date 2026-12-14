"use client";

import { useParams } from "next/navigation";
import { adminGetEvaluationProcess } from "@/lib/api";
import { ApplicantProfileView } from "@/components/process-detail";

export default function AdminApplicantProfilePage() {
  const { id, cvId } = useParams<{ id: string; cvId: string }>();
  return (
    <ApplicantProfileView
      processId={id}
      cvId={cvId}
      loadProcess={adminGetEvaluationProcess}
      processHref={`/admin/procesos/${id}`}
    />
  );
}
