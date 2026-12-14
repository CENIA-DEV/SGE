import type { SpreadsheetPreview } from "./spreadsheet-preview-core";

/**
 * The columns the evaluation pipeline reads from the applicants export, as
 * `backend/data/parsing/cv_parser.py` looks them up. Names are exact (accents,
 * case and spaces included): the parser indexes the row by name, so any of the
 * required ones missing makes the preprocessing job fail. Keep in sync.
 */
export const FIXED_COLUMNS = {
  required: [
    "Num Postulación",
    "Nombre Registral",
    "Primer Apellido",
    "Segundo Apellido",
  ],
  /** Either spelling is read; neither present leaves the location empty. */
  optional: [
    ["Nombre Comuna", "ubicNombreComuna"],
    ["Nombre Región", "ubicNombreRegion"],
  ],
} as const;

export type ApplicantsSection = {
  /** Label in the banner row (first table) above the section's columns. */
  label: string;
  required: readonly string[];
  optional: readonly string[];
  /**
   * Without it the run is blocked: every score (lexical, semantic, coverage)
   * is computed from it, so all applicants would tie at 0.
   */
  essential?: boolean;
};

/** Repeating sections: one slot of these fields per entry (job, degree, ...). */
export const SECTIONS: readonly ApplicantsSection[] = [
  {
    label: "EXPERIENCIA LABORAL",
    essential: true,
    required: [
      "Cargo",
      "Institución/Empresa ",
      "Período Ingreso",
      "Período Fin",
      "Descripción función/Responsabilidad",
    ],
    optional: [],
  },
  {
    label: "TITULO TÉCNICO",
    required: ["Institución"],
    optional: ["Título", "Area Estudio", "Fecha Titulación"],
  },
  {
    label: "PREGRADO",
    required: ["Institución"],
    optional: ["Titulo", "Area Estudio", "Fecha Titulación"],
  },
  {
    label: "POSTGRADO",
    required: ["Institución", "Nombre"],
    optional: ["Area Estudio"],
  },
  {
    label: "EDUCACIÓN MEDIA",
    required: ["Institución"],
    optional: ["Especialización", "Tipo Educación Media", "Año Finalización"],
  },
  {
    label: "POSTITULO",
    required: ["Nombre"],
    optional: ["Institución", "Num Horas"],
  },
  {
    label: "CURSO",
    required: ["Nombre"],
    optional: ["Institución", "Num Horas", "Año"],
  },
];

export type ColumnIssue = {
  /** The name the pipeline looks up. */
  expected: string;
  /** Section the column belongs to, or null for a fixed column. */
  section: string | null;
  /** A column of the file that differs only in accents, case or spacing. */
  found: string | null;
};

export type SectionIssue = {
  expected: string;
  /** A banner label that differs only in accents, case or spacing. */
  found: string | null;
  /** An `essential` section: the run is blocked without it. */
  essential: boolean;
  /** How the section's columns should look (first entry). */
  template: TemplateColumn[];
};

/**
 * How one column of the file reads to the pipeline: `ok` is read, `wrong` a
 * near-miss of a required column (the run would fail), `missing` a required
 * column absent from the file and `ignored` a column the pipeline never reads,
 * so its data is left out of the evaluation.
 */
export type FoundColumnStatus = "ok" | "wrong" | "missing" | "ignored";

export type FoundColumn = {
  name: string;
  status: FoundColumnStatus;
  /**
   * The name the pipeline reads instead: the fix for `wrong` and `missing`,
   * and for an `ignored` near-miss of an optional column.
   */
  expected: string | null;
};

export type TemplateColumn = {
  banner: string;
  name: string;
  required: boolean;
  /** Has to be added or renamed in the file. */
  needsFix: boolean;
};

/** One section of the file, as labelled in its banner row. */
export type ColumnGroup = {
  /** Banner label as written in the file (may be empty). */
  label: string;
  /**
   * `section` is one the pipeline reads in slots, `general` holds the
   * applicant's own columns, `unknown` is a section it does not read at all.
   */
  kind: "section" | "general" | "unknown";
  /** Entries in the file (`_1`, `_2`...); the columns shown are the first. */
  slots: number;
  columns: FoundColumn[];
  /** The expected columns, when the group has something to fix. */
  template: TemplateColumn[] | null;
};

export type ApplicantsColumnsCheck = {
  /** Why the columns could not be read at all (not the portal's layout). */
  structureError: string | null;
  /** Required columns the pipeline would not find: the run would fail. */
  issues: ColumnIssue[];
  /** Sections with no columns in the file. */
  missingSections: SectionIssue[];
  /** Every section of the file, in order, with each column's status. */
  groups: ColumnGroup[];
  /** Columns of the file the pipeline does not read (one per slot field). */
  ignoredCount: number;
};

/**
 * Where the staged file's column check stands. `checking` and `failed` hold
 * the evaluation back; `unchecked` (the file could not be parsed here) does
 * not, since the backend still validates the format on upload.
 */
export type ColumnsCheckState = "checking" | "ok" | "failed" | "unchecked";

/** Whether the evaluation must not run on these columns. */
export function columnsCheckFailed(check: ApplicantsColumnsCheck): boolean {
  return (
    Boolean(check.structureError) ||
    check.issues.length > 0 ||
    check.missingSections.some((section) => section.essential)
  );
}

/** Banner label of the applicant's own columns in the portal's export. */
export const GENERAL_SECTION_LABEL = "DATOS GENERALES";

/** Loose form used only to suggest which column was meant. */
function looseName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/** `_base_field_name`: drop pandas' `.1` dedup suffix, then the `_3` slot one. */
function baseFieldName(column: string): string {
  return column.replace(/\.\d+$/, "").replace(/_\d+$/, "");
}

/** `_detect_slot_template`: the shortest field cycle covering the section. */
function slotTemplate(fields: string[]): string[] {
  for (let size = 1; size <= fields.length; size++) {
    if (fields.length % size !== 0) continue;
    if (fields.every((field, i) => field === fields[i % size])) {
      return fields.slice(0, size);
    }
  }
  return fields;
}

function nearMatch(expected: string, candidates: string[]): string | null {
  const target = looseName(expected);
  return candidates.find((name) => looseName(name) === target) ?? null;
}

function templateOf(
  banner: string,
  required: readonly string[],
  optional: readonly string[],
  toFix: Set<string>,
  suffix: string,
): TemplateColumn[] {
  return [
    ...required.map((name) => ({
      banner,
      name: `${name}${suffix}`,
      required: true,
      needsFix: toFix.has(name),
    })),
    ...optional.map((name) => ({
      banner,
      name: `${name}${suffix}`,
      required: false,
      needsFix: false,
    })),
  ];
}

/**
 * Status of each column of a group: `read` are the names the pipeline reads
 * there, `issues` its required ones that are absent (near-misses become
 * `wrong`, the rest are appended as `missing`).
 */
function columnStatuses(
  columns: { name: string; field: string }[],
  read: readonly string[],
  issues: ColumnIssue[],
  suffix: string,
): FoundColumn[] {
  const fixes = new Map(
    issues.filter((i) => i.found !== null).map((i) => [i.found, i.expected]),
  );
  const found: FoundColumn[] = columns.map(({ name, field }) => {
    const fix = fixes.get(field);
    if (fix) return { name, status: "wrong", expected: fix };
    if (read.includes(field)) return { name, status: "ok", expected: null };
    return { name, status: "ignored", expected: nearMatch(field, [...read]) };
  });
  for (const issue of issues) {
    if (issue.found !== null) continue;
    found.push({
      name: `${issue.expected}${suffix}`,
      status: "missing",
      expected: issue.expected,
    });
  }
  return found;
}

/**
 * Check a parsed applicants export against the columns the pipeline reads,
 * the way `load_cv_spreadsheet` sees it: the first table's first row labels
 * each column's section, the second table holds the applicants under a
 * header row.
 */
export function checkApplicantsColumns(
  preview: SpreadsheetPreview,
): ApplicantsColumnsCheck {
  const [bannerSheet, dataSheet] = preview.sheets;
  if (!bannerSheet || !dataSheet || dataSheet.leadRow.length === 0) {
    return {
      structureError:
        "Se esperan dos tablas: una fila con los nombres de las secciones y, debajo, la tabla de postulantes.",
      issues: [],
      missingSections: [],
      groups: [],
      ignoredCount: 0,
    };
  }

  const banner = bannerSheet.leadRow;
  const headers = dataSheet.leadRow;
  const sectionsByLabel = new Map(SECTIONS.map((s) => [s.label, s]));

  // Consecutive columns under the same banner label, as the Excel shows them.
  const runs: { label: string; names: string[] }[] = [];
  headers.forEach((name, i) => {
    const label = banner[i] ?? "";
    const last = runs[runs.length - 1];
    if (last && last.label === label) last.names.push(name);
    else runs.push({ label, names: [name] });
  });

  const fixedRead = [
    ...FIXED_COLUMNS.required,
    ...FIXED_COLUMNS.optional.flat(),
  ];
  const fixedIssues: ColumnIssue[] = FIXED_COLUMNS.required
    .filter((expected) => !headers.includes(expected))
    .map((expected) => ({
      expected,
      section: null,
      found: nearMatch(expected, headers),
    }));

  const issues: ColumnIssue[] = [...fixedIssues];
  const groups: ColumnGroup[] = [];
  let ignoredCount = 0;
  let generalIndex = -1;

  for (const run of runs) {
    const section = sectionsByLabel.get(run.label);
    if (!section) {
      const columns = columnStatuses(
        run.names.map((name) => ({ name, field: name })),
        fixedRead,
        fixedIssues.filter((i) => i.found && run.names.includes(i.found)),
        "",
      );
      const reads = columns.some((c) => c.status !== "ignored");
      ignoredCount += columns.filter((c) => c.status === "ignored").length;
      if (reads && generalIndex < 0) generalIndex = groups.length;
      groups.push({
        label: run.label,
        kind: reads ? "general" : "unknown",
        slots: 1,
        columns,
        template: null,
      });
      continue;
    }

    const fields = run.names.map(baseFieldName);
    const template = slotTemplate(fields);
    const sectionIssues: ColumnIssue[] = section.required
      .filter((expected) => !template.includes(expected))
      .map((expected) => ({
        expected,
        section: section.label,
        found: nearMatch(expected, template),
      }));
    issues.push(...sectionIssues);
    const read = [...section.required, ...section.optional];
    ignoredCount += template.filter((field) => !read.includes(field)).length;
    groups.push({
      label: run.label,
      kind: "section",
      slots: Math.max(1, Math.floor(fields.length / template.length)),
      columns: columnStatuses(
        run.names
          .slice(0, template.length)
          .map((name) => ({ name, field: baseFieldName(name) })),
        read,
        sectionIssues,
        "_1",
      ),
      template:
        sectionIssues.length > 0
          ? templateOf(
              section.label,
              section.required,
              section.optional,
              new Set(sectionIssues.map((i) => i.expected)),
              "_1",
            )
          : null,
    });
  }

  // Fixed columns that are missing outright go to the applicant's own group.
  const absentFixed = fixedIssues.filter((i) => i.found === null);
  const placedFixed = fixedIssues.filter((i) => i.found !== null);
  if (fixedIssues.length > 0) {
    if (generalIndex < 0) {
      generalIndex = 0;
      groups.unshift({
        label: GENERAL_SECTION_LABEL,
        kind: "general",
        slots: 1,
        columns: [],
        template: null,
      });
    }
    const general = groups[generalIndex];
    general.kind = "general";
    general.columns.push(
      ...absentFixed.map((issue) => ({
        name: issue.expected,
        status: "missing" as const,
        expected: issue.expected,
      })),
    );
    // A near-miss sitting in another group still makes that group fixable.
    for (const group of groups) {
      if (group.kind === "section") continue;
      const hasFix = group.columns.some((c) => c.status === "wrong");
      if (group === general || hasFix) {
        group.template = templateOf(
          GENERAL_SECTION_LABEL,
          FIXED_COLUMNS.required,
          FIXED_COLUMNS.optional.map((names) => names[0]),
          new Set(
            (group === general ? fixedIssues : placedFixed).map(
              (i) => i.expected,
            ),
          ),
          "",
        );
      }
    }
  }

  const presentLabels = new Set(runs.map((run) => run.label));
  const bannerLabels = [...presentLabels].filter(Boolean);
  const missingSections: SectionIssue[] = SECTIONS.filter(
    (section) => !presentLabels.has(section.label),
  ).map((section) => ({
    expected: section.label,
    found: nearMatch(section.label, bannerLabels),
    essential: Boolean(section.essential),
    template: templateOf(
      section.label,
      section.required,
      section.optional,
      new Set(),
      "_1",
    ),
  }));

  return {
    structureError: null,
    issues,
    missingSections,
    groups,
    ignoredCount,
  };
}
