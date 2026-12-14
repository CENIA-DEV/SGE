"use client";

import { useState } from "react";
import { CheckCircle2, ChevronDown, XCircle } from "lucide-react";
import {
  FIXED_COLUMNS,
  SECTIONS,
  columnsCheckFailed,
  type ApplicantsColumnsCheck,
  type ColumnGroup,
  type FoundColumnStatus,
  type TemplateColumn,
} from "@/lib/applicants-columns";
import type { ApplicantsFileValidation } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ProcessAlert } from "./process-alert";

/** A column name verbatim: a trailing space is part of what the parser reads. */
function ColumnName({ name }: { name: string }) {
  return (
    <>
      <code className="bg-muted text-foreground rounded px-1 py-0.5 font-mono text-xs whitespace-pre">
        {name}
      </code>
      {name.endsWith(" ") ? (
        <span className="text-muted-foreground text-xs">
          {" "}
          (termina en un espacio)
        </span>
      ) : null}
    </>
  );
}

/** Every column the pipeline reads, fixed ones first, then each section's. */
function ExpectedFormat() {
  return (
    <div className="border-border bg-surface space-y-4 rounded-md border p-3 text-sm">
      <div className="space-y-1.5">
        <p className="text-foreground font-medium">
          Columnas de la tabla de postulantes
        </p>
        <ul className="list-disc space-y-1 pl-5">
          {FIXED_COLUMNS.required.map((name) => (
            <li key={name}>
              <ColumnName name={name} />
            </li>
          ))}
          {FIXED_COLUMNS.optional.map((names) => (
            <li key={names[0]}>
              <ColumnName name={names[0]} /> o <ColumnName name={names[1]} />
              <span className="text-muted-foreground text-xs"> (opcional)</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="space-y-1.5">
        <p className="text-foreground font-medium">Secciones</p>
        <p className="text-muted-foreground text-xs">
          El nombre de la sección va en la fila superior, sobre sus columnas.
          Cada entrada repite las mismas columnas (por ejemplo,{" "}
          <ColumnName name="Cargo_1" />, <ColumnName name="Cargo_2" />
          ).
        </p>
        <ul className="space-y-2">
          {SECTIONS.map((section) => (
            <li key={section.label}>
              <ColumnName name={section.label} />
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {section.required.map((name) => (
                  <li key={name}>
                    <ColumnName name={name} />
                  </li>
                ))}
                {section.optional.map((name) => (
                  <li key={name}>
                    <ColumnName name={name} />
                    <span className="text-muted-foreground text-xs">
                      {" "}
                      (opcional)
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const CELL =
  "border-border border px-2 py-1 text-left align-top whitespace-pre";

const FOUND_CELL: Record<FoundColumnStatus, string> = {
  ok: "text-foreground",
  ignored: "bg-caution-muted text-foreground",
  wrong: "bg-destructive/10 text-destructive font-medium",
  missing: "border-dashed bg-destructive/5 text-destructive font-medium",
};

const NOTE = "block text-[10px] font-normal";

/** A banner cell over a header row, laid out like the Excel. */
function ColumnsTable({
  caption,
  label,
  children,
}: {
  caption?: string;
  label: string;
  children: React.ReactNode[];
}) {
  return (
    <div className="space-y-1">
      {caption ? (
        <p className="text-muted-foreground text-xs font-medium">{caption}</p>
      ) : null}
      <div className="overflow-x-auto">
        <table className="border-collapse text-xs">
          <thead>
            <tr>
              <th
                colSpan={children.length}
                className={`${CELL} bg-muted text-foreground font-semibold`}
              >
                {label || "(sin nombre de sección)"}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>{children}</tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TemplateTable({
  caption,
  columns,
}: {
  caption: string;
  columns: TemplateColumn[];
}) {
  return (
    <ColumnsTable caption={caption} label={columns[0]?.banner ?? ""}>
      {columns.map((column) => (
        <td
          key={column.name}
          className={`${CELL} ${
            column.needsFix
              ? "bg-success-muted text-success-foreground font-medium"
              : column.required
                ? "text-foreground"
                : "text-muted-foreground"
          }`}
        >
          {column.name}
          {!column.required ? <span className={NOTE}>opcional</span> : null}
        </td>
      ))}
    </ColumnsTable>
  );
}

/**
 * One section of the file: its columns colored by status, and the fix.
 * `onlyErrors` leaves out the columns the run ignores, so a section shown
 * under the error lists only what blocks it.
 */
function GroupView({
  group,
  onlyErrors = false,
}: {
  group: ColumnGroup;
  onlyErrors?: boolean;
}) {
  const columns = onlyErrors
    ? group.columns.filter((column) => column.status !== "ignored")
    : group.columns;
  return (
    <div className="border-border bg-card space-y-3 rounded-md border p-3">
      <p className="text-foreground text-sm font-medium">
        {group.label || "Sin nombre de sección"}
        <span className="text-muted-foreground text-xs font-normal">
          {group.kind === "unknown"
            ? " · sección que el motor no reconoce"
            : group.slots > 1
              ? ` · ${group.slots} entradas; se muestra la primera (_2, _3… repiten las mismas columnas)`
              : ""}
        </span>
      </p>
      <ColumnsTable label={group.label}>
        {columns.map((column, i) => (
          <td key={i} className={`${CELL} ${FOUND_CELL[column.status]}`}>
            {column.status === "missing" ? (
              <span className="block text-[10px] font-semibold uppercase">
                Falta
              </span>
            ) : null}
            {column.name}
            {column.status === "wrong" ? (
              <span className={NOTE}>debe ser: {column.expected}</span>
            ) : column.status === "ignored" && column.expected ? (
              <span className={NOTE}>se lee como: {column.expected}</span>
            ) : null}
          </td>
        ))}
      </ColumnsTable>
      {group.template ? (
        <TemplateTable
          caption="Plantilla que sí se procesa"
          columns={group.template}
        />
      ) : null}
    </div>
  );
}

function Swatch({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`border-border h-3 w-3 rounded-sm border ${className}`}
      />
      {label}
    </span>
  );
}

/**
 * What the column check found in the staged Excel: every section of the file
 * with its columns colored by how the pipeline reads them (red blocks the
 * run, yellow is left out of the evaluation) and the template for whatever
 * has to be fixed, including a missing EXPERIENCIA LABORAL section.
 */
export function ColumnsCheckDetails({
  check,
  engineValid,
}: {
  check: ApplicantsColumnsCheck;
  /** The backend parsed the whole file without problems. */
  engineValid: boolean;
}) {
  const failing = columnsCheckFailed(check);
  const essentialMissing = check.missingSections.filter((s) => s.essential);
  const [showMap, setShowMap] = useState(false);
  const [showFormat, setShowFormat] = useState(false);
  // Groups the run would fail on lead, right under the error; the rest of
  // the file's sections stay in the column map below.
  const isFailing = (group: ColumnGroup) =>
    group.columns.some((c) => c.status === "wrong" || c.status === "missing");
  const failingGroups = check.groups.filter(isFailing);
  const otherGroups = check.groups.filter((group) => !isFailing(group));
  const onlySectionMissing = !check.structureError && check.issues.length === 0;

  return (
    <div className="space-y-3">
      {!failing && engineValid ? (
        <ProcessAlert icon={CheckCircle2} tone="success" title="Formato válido">
          <p className="text-foreground text-xs">
            El Excel tiene el formato esperado y se puede evaluar.
          </p>
        </ProcessAlert>
      ) : null}

      {failing ? (
        <ProcessAlert
          icon={XCircle}
          tone="error"
          title={
            onlySectionMissing
              ? `Falta la sección ${essentialMissing.map((s) => s.expected).join(", ")}`
              : "Las columnas del Excel no coinciden con el formato esperado"
          }
        >
          <p className="text-foreground text-xs">
            No se puede evaluar con este archivo. Corrige lo marcado en rojo
            según la plantilla (en verde lo que debes agregar o renombrar) y
            vuelve a cargarlo.
          </p>
          {check.structureError ? (
            <p className="text-foreground text-sm">{check.structureError}</p>
          ) : null}
          {essentialMissing.length > 0 ? (
            <p className="text-foreground text-xs">
              Los puntajes del ranking (léxico, semántico y de cobertura) se
              calculan a partir de la experiencia laboral: sin ella no se puede
              evaluar a los postulantes.
            </p>
          ) : null}
        </ProcessAlert>
      ) : null}

      {failingGroups.map((group, i) => (
        <GroupView
          key={`failing-${group.label}-${i}`}
          group={group}
          onlyErrors
        />
      ))}

      {essentialMissing.map((section) => (
        <div
          key={section.expected}
          className="border-destructive/30 bg-destructive/5 space-y-2 rounded-md border p-3"
        >
          <p className="text-foreground text-sm font-medium">
            {section.expected}
            <span className="text-destructive text-xs font-normal">
              {" "}
              · falta en el Excel
            </span>
          </p>
          {section.found ? (
            <p className="text-foreground text-xs">
              En tu Excel aparece como <ColumnName name={section.found} />; el
              motor solo la reconoce con el nombre exacto.
            </p>
          ) : null}
          <TemplateTable
            caption="Así deberían verse sus columnas (primera entrada)"
            columns={section.template}
          />
        </div>
      ))}

      {otherGroups.length > 0 ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          aria-expanded={showMap}
          onClick={() => setShowMap((open) => !open)}
        >
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${showMap ? "rotate-180" : ""}`}
          />
          {showMap
            ? "Ocultar el resto de columnas del Excel"
            : "Ver el resto de columnas del Excel"}
        </Button>
      ) : null}

      {showMap ? (
        <div className="space-y-3">
          <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <Swatch className="bg-card" label="Se usa en la evaluación" />
            <Swatch
              className="bg-caution-muted"
              label="No se considera en la evaluación"
            />
            <Swatch className="bg-destructive/10" label="Impide evaluar" />
            <Swatch
              className="bg-success-muted"
              label="Cómo corregirlo (plantilla)"
            />
          </div>
          {otherGroups.map((group, i) => (
            <GroupView key={`${group.label}-${i}`} group={group} />
          ))}
        </div>
      ) : null}

      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          aria-expanded={showFormat}
          onClick={() => setShowFormat((open) => !open)}
        >
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${showFormat ? "rotate-180" : ""}`}
          />
          {showFormat ? "Ocultar formato completo" : "Ver formato completo"}
        </Button>
      </div>
      {showFormat ? <ExpectedFormat /> : null}
    </div>
  );
}

/**
 * What the pipeline's own parser (run by the backend) could not read: a
 * problem per column, with how many applicants it affects and where.
 */
export function EngineProblems({
  validation,
}: {
  validation: ApplicantsFileValidation;
}) {
  return (
    <ProcessAlert
      icon={XCircle}
      tone="error"
      title="El motor de evaluación no puede procesar este Excel"
    >
      <p className="text-foreground text-xs">
        No se puede evaluar con este archivo. Corrige estos datos en el Excel y
        vuelve a cargarlo.
      </p>
      <ul className="text-foreground list-disc space-y-2 pl-5 text-sm">
        {validation.problems.map((problem, i) => (
          <li key={`${problem.kind}-${problem.column}-${i}`}>
            <p>{problem.message}</p>
            {problem.rows > 0 ? (
              <p className="text-muted-foreground text-xs">
                {problem.rows === 1
                  ? "1 postulación"
                  : `${problem.rows} postulaciones`}
                {problem.examples.length > 0
                  ? ` · por ejemplo: ${problem.examples
                      .map(
                        (example) =>
                          `fila ${example.row}${
                            example.applicant_id
                              ? ` (postulación ${example.applicant_id})`
                              : ""
                          }${example.value ? `: «${example.value}»` : ""}`,
                      )
                      .join("; ")}`
                  : ""}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </ProcessAlert>
  );
}
