"use client";

import { useEffect, useState } from "react";
import { listMyEvaluationProcesses, type EvaluationProcess } from "@/lib/api";
import { ProcessesDirectory } from "@/components/processes-directory";

export default function ProcessesPage() {
  const [processes, setProcesses] = useState<EvaluationProcess[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    listMyEvaluationProcesses().then((rows) => {
      if (!cancelled) {
        setProcesses(rows);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <ProcessesDirectory
      processes={processes}
      loading={loading}
      variant="me"
      canCreate
      title="Procesos de evaluación"
      description="Tu biblioteca personal de procesos de evaluación. Al abrir uno podrás asociar la pauta y subir los CVs."
    />
  );
}
