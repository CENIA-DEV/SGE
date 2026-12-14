"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { EvaluationProcess } from "@/lib/api";
import { ApiProcessDetail } from "./api-process-detail";
import { UUID_RE } from "./constants";

/**
 * The `/procesos/[id]` route body shared by both role groups: loads the
 * process through the role's endpoint and handles the loading / not-found
 * states before handing it to `ApiProcessDetail`.
 */
export function ProcessDetailPage({
  fetchProcess,
  listHref,
  listLabel,
  isAdmin = false,
}: {
  fetchProcess: (id: string) => Promise<EvaluationProcess | null>;
  listHref: string;
  listLabel?: string;
  isAdmin?: boolean;
}) {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const idValid = UUID_RE.test(id);
  const [process, setProcess] = useState<EvaluationProcess | null>(null);
  const [loading, setLoading] = useState(idValid);

  useEffect(() => {
    if (!idValid) return;
    let cancelled = false;
    fetchProcess(id).then((row) => {
      if (!cancelled) {
        setProcess(row);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [id, idValid, fetchProcess]);

  if (loading) {
    return (
      <p className="text-muted-foreground p-12 text-center text-sm">
        Cargando proceso…
      </p>
    );
  }

  if (!idValid || !process) {
    return (
      <div className="text-muted-foreground p-12 text-center text-sm">
        Proceso no encontrado.{" "}
        <Link href={listHref} className="gob-link-primary">
          Volver a procesos
        </Link>
      </div>
    );
  }

  return (
    <ApiProcessDetail
      process={process}
      onUpdated={setProcess}
      listHref={listHref}
      listLabel={listLabel}
      isAdmin={isAdmin}
    />
  );
}
