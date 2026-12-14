"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GuidelinesDirectory } from "@/components/guidelines-directory";
import { listGuidelines, type Guideline } from "@/lib/api";

export default function EvaluatorGuidelinesPage() {
  const [guidelines, setGuidelines] = useState<Guideline[]>([]);

  useEffect(() => {
    const refresh = () =>
      void listGuidelines()
        .then(setGuidelines)
        .catch(() => toast.error("No se pudieron cargar las pautas."));
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  return (
    <GuidelinesDirectory
      guidelines={guidelines}
      title="Pautas de evaluación"
      description="Tu biblioteca de pautas. Ábrela para revisar criterios o ver los procesos que la usan."
      detailHref={(id) => `/pautas/${id}`}
      onDeleted={(id) =>
        setGuidelines((prev) => prev.filter((g) => g.id !== id))
      }
    />
  );
}
