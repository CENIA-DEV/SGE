"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Award,
  Briefcase,
  ChevronRight,
  GraduationCap,
  Loader2,
  MapPin,
} from "lucide-react";
import {
  getApplicantProfile,
  type ApplicantProfile,
  type EvaluationProcess,
} from "@/lib/api";
import { Card } from "@/components/ui/card";
import { UUID_RE } from "./constants";

const MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sept",
  "oct",
  "nov",
  "dic",
];

/** The pipeline writes "YYYY", "YYYY-MM" or "YYYY-MM-DD"; show month + year. */
function formatCvDate(value: string | null) {
  if (!value) return null;
  const [year, month] = value.split("-");
  const index = Number(month) - 1;
  return MONTHS[index] ? `${MONTHS[index]} ${year}` : year;
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Briefcase;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="border-border bg-card p-6 shadow-none">
      <div className="mb-4 flex items-center gap-2">
        <Icon className="text-primary h-4 w-4" />
        <h2 className="text-foreground text-sm font-semibold">{title}</h2>
      </div>
      {children}
    </Card>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground text-sm">{children}</p>;
}

function ProfileBody({ applicant }: { applicant: ApplicantProfile }) {
  return (
    <div className="space-y-4">
      <Section icon={Briefcase} title="Experiencia laboral">
        {applicant.work_experience.length ? (
          <ol className="space-y-5">
            {applicant.work_experience.map((job, index) => {
              const start = formatCvDate(job.start_date);
              const end = job.end_date ? formatCvDate(job.end_date) : "Actual";
              return (
                <li
                  key={`${job.company}-${job.start_date}-${index}`}
                  className="border-border border-l-2 pl-4"
                >
                  <p className="text-foreground text-sm font-semibold">
                    {job.job_title ?? "Cargo sin nombre"}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {[job.company, start ? `${start} – ${end}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {job.description ? (
                    <p className="text-foreground mt-2 text-sm whitespace-pre-line">
                      {job.description}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        ) : (
          <Empty>No registra experiencia laboral.</Empty>
        )}
      </Section>

      <Section icon={GraduationCap} title="Formación académica">
        {applicant.education.length ? (
          <ul className="space-y-4">
            {applicant.education.map((item, index) => (
              <li key={`${item.institution}-${index}`}>
                <p className="text-foreground text-sm font-semibold">
                  {item.degree ?? "Sin título informado"}
                  {item.level ? (
                    <span className="border-border bg-surface text-muted-foreground ml-2 rounded-md border px-1.5 py-0.5 text-[11px] font-medium capitalize">
                      {item.level}
                    </span>
                  ) : null}
                </p>
                <p className="text-muted-foreground text-xs">
                  {[
                    item.institution,
                    item.field_of_study,
                    formatCvDate(item.graduation_date),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No registra formación académica.</Empty>
        )}
      </Section>

      <Section icon={Award} title="Certificaciones y cursos">
        {applicant.certifications.length ? (
          <ul className="space-y-3">
            {applicant.certifications.map((cert, index) => (
              <li key={`${cert.name}-${index}`}>
                <p className="text-foreground text-sm font-medium">
                  {cert.name ?? "Sin nombre"}
                </p>
                <p className="text-muted-foreground text-xs">
                  {[
                    cert.institution,
                    cert.hours ? `${cert.hours} horas` : null,
                    cert.year ? String(cert.year) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No registra certificaciones.</Empty>
        )}
      </Section>
    </div>
  );
}

/**
 * The applicant's parsed CV inside a process. Shared by the admin and
 * evaluator routes, which differ only in how they load the process.
 */
export function ApplicantProfileView({
  processId,
  cvId,
  loadProcess,
  processHref,
}: {
  processId: string;
  cvId: string;
  loadProcess: (id: string) => Promise<EvaluationProcess | null>;
  processHref: string;
}) {
  const valid = UUID_RE.test(processId) && /^\d+$/.test(cvId);
  const [state, setState] = useState<{
    process?: EvaluationProcess | null;
    applicant?: ApplicantProfile;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    void (async () => {
      const process = await loadProcess(processId);
      if (!process) {
        if (!cancelled) setState({ process: null });
        return;
      }
      const result = await getApplicantProfile(process, cvId);
      if (cancelled) return;
      setState(
        result.ok
          ? { process, applicant: result.applicant }
          : {
              process,
              error: result.error ?? "No se pudo cargar el perfil.",
            },
      );
    })();
    return () => {
      cancelled = true;
    };
    // loadProcess is a stable module-level function in both routes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processId, cvId, valid]);

  if (!valid || state?.process === null) {
    return (
      <div className="text-muted-foreground p-12 text-center text-sm">
        Postulante no encontrado.{" "}
        <Link href={processHref} className="gob-link-primary">
          Volver al proceso
        </Link>
      </div>
    );
  }

  if (state === null) {
    return (
      <p className="text-muted-foreground flex items-center justify-center gap-2 p-12 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando perfil…
      </p>
    );
  }

  const { process, applicant, error } = state;
  const name = applicant?.profile.full_name ?? "Postulante";

  return (
    <div className="max-w-4xl">
      <div className="text-muted-foreground mb-4 flex items-center gap-1 text-xs">
        <Link href={processHref} className="gob-link">
          {process?.code}
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="text-foreground">{name}</span>
      </div>

      <Card className="border-border bg-card mb-4 p-6 shadow-none">
        <Link href={processHref} className="gob-link-back mb-3 text-xs">
          <ArrowLeft className="h-3.5 w-3.5" /> Volver a resultados
        </Link>
        <h1 className="text-foreground text-2xl leading-tight font-semibold tracking-tight">
          {name}
        </h1>
        <div className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {applicant?.profile.location ? (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4" />
              {applicant.profile.location}
            </span>
          ) : null}
          <span>ID postulación: {cvId}</span>
          {process ? <span>{process.name}</span> : null}
        </div>
      </Card>

      {applicant ? (
        <ProfileBody applicant={applicant} />
      ) : (
        <Card className="border-border bg-card p-6 shadow-none">
          <p className="text-error text-sm">{error}</p>
        </Card>
      )}
    </div>
  );
}
