/** The three scoring engines, in the order the pipeline runs them. */
export type MetricKey = "lexical" | "semantic" | "coverage";

export type MetricDefinition = {
  key: MetricKey;
  label: string;
  /** What the engine actually compares — shown in the column's help tooltip. */
  what: string;
  /** The range the raw score lives in, stated verbatim in the UI. */
  scale: string;
  /** Renders a raw score the way its own scale reads. */
  format: (score: number) => string;
  /** Brand-adjacent colour used for this engine in every chart. */
  color: string;
};

/**
 * Scales are taken from the scorers themselves, not assumed:
 * BM25 (`data/scoring/lexical.py`) is unbounded, cosine similarity
 * (`semantic.py`) lands in 0-1 and coverage (`coverage.py`) is a weighted
 * share, so it is a true percentage.
 */
export const METRICS: MetricDefinition[] = [
  {
    key: "lexical",
    label: "Léxico",
    what: "Compara palabra por palabra las experiencias laborales con el perfil del cargo. Premia coincidencias literales de términos, oficios y tecnologías.",
    scale:
      "Puntaje BM25 sin tope superior. Solo es comparable entre postulantes de este mismo proceso.",
    format: (score) => score.toFixed(2),
    color: "#00135A",
  },
  {
    key: "semantic",
    label: "Semántico",
    what: "Compara el significado de las experiencias laborales con el perfil. Reconoce equivalencias aunque no se usen las mismas palabras.",
    scale: "Similitud de 0 a 1, donde 1 es un calce perfecto de significado.",
    format: (score) => score.toFixed(3),
    color: "#4282E0",
  },
  {
    key: "coverage",
    label: "Cobertura",
    what: "Mide qué parte de las habilidades del perfil aparece en el currículum. Las habilidades explícitas pesan 1,0; las esenciales 0,6 y las opcionales 0,3.",
    scale: "Porcentaje de 0% a 100% del peso total de habilidades del perfil.",
    format: (score) => `${(score * 100).toFixed(1)}%`,
    color: "#7EA6E0",
  },
];

export const FUSION_METRIC = {
  label: "Puntaje combinado",
  what: "Fusiona las tres posiciones con Reciprocal Rank Fusion: cada motor aporta 1/(60 + posición). Define el orden final del ranking.",
  scale:
    "De 0 a 0,0492 (el máximo teórico, 3/61, lo alcanzaría quien quedara primero en los tres motores).",
  format: (score: number) => score.toFixed(4),
} as const;

/**
 * Min-max normalisation inside the run.
 *
 * Only for visual comparison: the three engines live on different scales, so
 * plotting raw BM25 next to a 0-1 similarity would be meaningless. Always label
 * the result as normalised.
 */
export function normalize(values: number[]): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  if (!Number.isFinite(span) || span === 0) return values.map(() => 1);
  return values.map((value) => (value - min) / span);
}
