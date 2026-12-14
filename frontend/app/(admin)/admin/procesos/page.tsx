"use client";

import { useEffect, useState } from "react";
import {
  adminListEvaluationProcesses,
  getMe,
  type EvaluationProcess,
} from "@/lib/api";
import { ProcessesDirectory } from "@/components/processes-directory";

export default function AdminProcessesPage() {
  const [processes, setProcesses] = useState<EvaluationProcess[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSuperuser, setIsSuperuser] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([adminListEvaluationProcesses(), getMe()]).then(
      ([rows, user]) => {
        if (cancelled) return;
        setProcesses(rows);
        setIsSuperuser(Boolean(user?.is_superuser));
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <ProcessesDirectory
      processes={processes}
      loading={loading}
      variant="admin"
      title="Procesos y resultados"
      description={
        isSuperuser
          ? "Supervisa los procesos organizados por grupo de trabajo."
          : "Supervisa los procesos de tu grupo de trabajo."
      }
      detailHref={(id) => `/admin/procesos/${id}`}
    />
  );
}
