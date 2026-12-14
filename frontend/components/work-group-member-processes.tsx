"use client";

import { useEffect, useState } from "react";
import {
  adminListWorkGroupMemberProcesses,
  type EvaluationProcess,
} from "@/lib/api";
import { ProcessesDirectory } from "@/components/processes-directory";

export function WorkGroupMemberProcesses({
  groupId,
  detailHref,
}: {
  groupId: string;
  detailHref?: (id: string) => string;
}) {
  const [processes, setProcesses] = useState<EvaluationProcess[]>([]);
  const [loading, setLoading] = useState(true);
  const resolvedDetailHref =
    detailHref ?? ((id: string) => `/admin/procesos/${id}`);

  useEffect(() => {
    let cancelled = false;
    adminListWorkGroupMemberProcesses(groupId).then((rows) => {
      if (!cancelled) {
        setProcesses(rows);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [groupId]);

  return (
    <ProcessesDirectory
      processes={processes}
      loading={loading}
      variant="admin"
      compact
      detailHref={resolvedDetailHref}
      emptyTitle="Aún no hay procesos de los integrantes"
      emptyDescription="Cuando un integrante de este grupo cree un proceso, aparecerá aquí."
    />
  );
}
