"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import {
  getGuidelineScores,
  getProcessResults,
  type EvaluationProcess,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

/** Builds and downloads the PDF report of a finished run. */
export function ResultsDownloadButton({
  process,
}: {
  process: EvaluationProcess;
}) {
  const [downloadingResults, setDownloadingResults] = useState(false);

  /**
   * The manual counterpart to the notification email. The evaluation runs in
   * Google Cloud Workflows for several minutes and the page does not poll, so
   * this is how whoever stayed here pulls the outcome in.
   */
  const downloadResults = async () => {
    if (!process.results || downloadingResults) return;
    setDownloadingResults(true);
    try {
      const [result, guideline] = await Promise.all([
        getProcessResults(process),
        getGuidelineScores(process),
      ]);
      if (!result.ok || !result.results) {
        toast.error(result.error ?? "No se pudieron descargar los resultados.");
        return;
      }
      // A run without pauta scores still gets its report; one whose pauta
      // scores failed to load does not, or it would come out incomplete.
      if (!guideline.ok || !guideline.scores) {
        toast.error("No se pudo generar el informe PDF.", {
          description:
            guideline.error ?? "No se pudo cargar la evaluación por pauta.",
        });
        return;
      }
      // Imported here so jsPDF only reaches the browser when a report is
      // actually requested.
      const { downloadResultsReport } = await import("@/lib/results-pdf");
      await downloadResultsReport(
        process,
        result.results.entries,
        guideline.scores.entries,
      );
      toast.success("Informe descargado");
    } catch {
      toast.error("No se pudo generar el informe PDF.");
    } finally {
      setDownloadingResults(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      className="gap-2"
      disabled={!process.results || downloadingResults}
      onClick={() => void downloadResults()}
    >
      {downloadingResults ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Download className="h-4 w-4" />
      )}
      Descargar informe (PDF)
    </Button>
  );
}
