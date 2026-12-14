import {
  isEvaluated,
  type EvaluatedGuidelineScoreEntry,
  type EvaluationProcess,
  type EvaluationResultEntry,
  type GuidelineScoreEntry,
} from "@/lib/api";
import {
  candidateName,
  densePlaces,
  formatPoints,
} from "@/lib/guideline-scores";
import { FUSION_METRIC, METRICS } from "@/lib/evaluation-metrics";

/** gob.cl brand palette, duplicated here because a PDF has no CSS tokens. */
const BRAND = {
  primary: [0, 19, 90] as [number, number, number],
  primaryLight: [66, 130, 224] as [number, number, number],
  accent: [200, 32, 24] as [number, number, number],
  ink: [33, 33, 33] as [number, number, number],
  muted: [110, 116, 128] as [number, number, number],
  line: [223, 226, 232] as [number, number, number],
  surface: [246, 247, 250] as [number, number, number],
};

const MARGIN = 14;
const LOGO_PATH = "/brand/sge-logo.png";

/** The logo is optional: a missing asset must not cost the user their report. */
async function loadLogo(): Promise<string | null> {
  try {
    const response = await fetch(LOGO_PATH);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function formatDate(value?: string | null) {
  const date = value ? new Date(value) : new Date();
  return new Intl.DateTimeFormat("es-CL", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(Number.isNaN(date.getTime()) ? new Date() : date);
}

export async function downloadResultsReport(
  process: EvaluationProcess,
  entries: EvaluationResultEntry[],
  guidelineEntries: GuidelineScoreEntry[] = [],
) {
  // Loaded on demand: the report is a rare action and jsPDF is a heavy import
  // that would otherwise sit in the process detail bundle.
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - MARGIN * 2;
  const logo = await loadLogo();

  // ---- Header band -------------------------------------------------------
  doc.setFillColor(...BRAND.primary);
  doc.rect(0, 0, pageWidth, 34, "F");
  doc.setFillColor(...BRAND.accent);
  doc.rect(0, 34, pageWidth, 1.6, "F");

  if (logo) {
    try {
      doc.addImage(logo, "PNG", MARGIN, 8, 18, 18);
    } catch {
      /* A logo that jsPDF cannot decode is not worth failing the report. */
    }
  }
  const titleX = logo ? MARGIN + 23 : MARGIN;
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("Informe de evaluación", titleX, 16);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Sistema de Gestión de Evaluaciones · Servicio Civil", titleX, 22.5);
  doc.text(`Generado el ${formatDate()}`, pageWidth - MARGIN, 22.5, {
    align: "right",
  });

  let y = 46;

  // ---- Process identity --------------------------------------------------
  doc.setTextColor(...BRAND.ink);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  const nameLines = doc.splitTextToSize(
    process.name || "Proceso",
    contentWidth,
  );
  doc.text(nameLines, MARGIN, y);
  y += nameLines.length * 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...BRAND.muted);
  doc.text(`Código: ${process.code}`, MARGIN, y);
  y += 8;

  // ---- Ranking table -----------------------------------------------------
  y = sectionTitle(
    doc,
    "Ranking de postulantes según el motor de evaluación",
    y,
  );
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN, top: 20 },
    head: [
      [
        "#",
        "Postulante",
        "Léxico",
        "Semántico",
        "Cobertura",
        FUSION_METRIC.label,
      ],
    ],
    body: entries.map((entry) => [
      String(entry.rank),
      entry.full_name,
      `${METRICS[0].format(entry.lexical.score)}  (${entry.lexical.rank}°)`,
      `${METRICS[1].format(entry.semantic.score)}  (${entry.semantic.rank}°)`,
      `${METRICS[2].format(entry.coverage.score)}  (${entry.coverage.rank}°)`,
      FUSION_METRIC.format(entry.fusion_score),
    ]),
    styles: { fontSize: 8, cellPadding: 2, textColor: BRAND.ink },
    headStyles: {
      fillColor: BRAND.primary,
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    alternateRowStyles: { fillColor: BRAND.surface },
    columnStyles: {
      0: { cellWidth: 10, halign: "right" },
      5: { halign: "right", fontStyle: "bold" },
    },
    didDrawPage: (data) => {
      // Page 1 already carries the header band and the process identity.
      if (data.pageNumber === 1) return;
      doc.setFontSize(8);
      doc.setTextColor(...BRAND.muted);
      doc.text(
        "Ranking de postulantes según el motor de evaluación",
        MARGIN,
        14,
      );
    },
  });

  // ---- Guideline scores table -------------------------------------------
  if (guidelineEntries.length) {
    const places = densePlaces(guidelineEntries);
    // Applicants without a score have no place: they go last.
    const ordered = [...guidelineEntries].sort(
      (a, b) =>
        (places.get(a.cv_id) ?? Infinity) - (places.get(b.cv_id) ?? Infinity),
    );
    // Its own page, so the two rankings never read as one table.
    doc.addPage();
    const startY = sectionTitle(
      doc,
      "Ranking de postulantes según evaluación de la pauta",
      20,
    );
    autoTable(doc, {
      startY,
      margin: { left: MARGIN, right: MARGIN, top: 20 },
      head: [
        ["#", "Postulante", "Puntaje", "Cumplimiento", "Criterios cumplidos"],
      ],
      body: ordered.map((entry) =>
        isEvaluated(entry)
          ? [
              String(places.get(entry.cv_id) ?? ""),
              candidateName(entry),
              `${formatPoints(entry.evaluation.total_score)} / ${formatPoints(entry.evaluation.max_total_score)}`,
              `${entry.evaluation.compliance_percentage.toFixed(0)}%`,
              metCriteria(entry),
            ]
          : ["—", candidateName(entry), "No evaluado", "—", entry.error ?? "—"],
      ),
      styles: { fontSize: 8, cellPadding: 2, textColor: BRAND.ink },
      headStyles: {
        fillColor: BRAND.primary,
        textColor: [255, 255, 255],
        fontStyle: "bold",
      },
      alternateRowStyles: { fillColor: BRAND.surface },
      columnStyles: {
        0: { cellWidth: 10, halign: "right" },
        1: { cellWidth: 45 },
        2: { cellWidth: 18, halign: "right", fontStyle: "bold" },
        3: { cellWidth: 24, halign: "right" },
      },
      didDrawPage: (data) => {
        if (data.pageNumber === 1) return;
        doc.setFontSize(8);
        doc.setTextColor(...BRAND.muted);
        doc.text(
          "Ranking de postulantes según evaluación de la pauta",
          MARGIN,
          14,
        );
      },
    });
  }

  // ---- Footer on every page ---------------------------------------------
  const pageHeight = doc.internal.pageSize.getHeight();
  const total = doc.getNumberOfPages();
  for (let page = 1; page <= total; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...BRAND.line);
    doc.line(MARGIN, pageHeight - 12, pageWidth - MARGIN, pageHeight - 12);
    doc.setFontSize(7.5);
    doc.setTextColor(...BRAND.muted);
    doc.text(
      `${process.code} · Resultados referenciales: apoyan la revisión, no la reemplazan.`,
      MARGIN,
      pageHeight - 7.5,
    );
    doc.text(`${page} / ${total}`, pageWidth - MARGIN, pageHeight - 7.5, {
      align: "right",
    });
  }

  const safeCode =
    process.code
      .trim()
      .replace(/[^\w.\-]+/g, "_")
      .replace(/^[._-]+|[._-]+$/g, "")
      .slice(0, 80) || "proceso";
  doc.save(`informe-resultados-${safeCode}.pdf`);
}

/** One line per criterion the candidate met, as the on-screen detail lists them. */
function metCriteria(entry: EvaluatedGuidelineScoreEntry): string {
  const lines = entry.evaluation.factors_evaluation.flatMap((factor) =>
    factor.subfactors.flatMap((subfactor) =>
      subfactor.criteria_evaluations
        .filter((criterion) => criterion.is_met)
        .map(
          (criterion) =>
            `${subfactor.subfactor_name}: ${criterion.criterion_description} (${formatPoints(criterion.assigned_points)}/${formatPoints(criterion.max_points)})`,
        ),
    ),
  );
  return lines.join("\n") || "—";
}

function sectionTitle(
  doc: import("jspdf").jsPDF,
  text: string,
  y: number,
): number {
  doc.setTextColor(...BRAND.primary);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text(text, MARGIN, y);
  doc.setDrawColor(...BRAND.line);
  doc.line(MARGIN, y + 2, doc.internal.pageSize.getWidth() - MARGIN, y + 2);
  doc.setFont("helvetica", "normal");
  return y + 7;
}
