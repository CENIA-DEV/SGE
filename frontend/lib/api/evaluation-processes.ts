import { PUBLIC_BASE, processApiBase, readDetail, sendJson } from "./client";
import type { GuidelineSummary } from "./guidelines";
import { invalidateRunCache } from "./run-cache";
import type { ManagedWorkGroupBrief } from "./users";

/* —— Evaluation processes —— */

export type EvaluationProcessStatus =
  "draft" | "eval_ready" | "in_evaluation" | "completed" | "archived";

export type EvaluationProcessMyAccess = "owner" | "admin";

export type EvaluationProcess = {
  id: string;
  code: string;
  name: string;
  required_profile: string | null;
  guideline_id: string | null;
  guideline: GuidelineSummary | null;
  cvs_url: string | null;
  applicant_count: number;
  status: EvaluationProcessStatus;
  results: string | null;
  /** When the pipeline run in flight (or the last one) started. */
  evaluation_started_at: string | null;
  /** Why the last run ended without results; null while one is healthy. */
  evaluation_error: string | null;
  created_at: string;
  updated_at: string;
  created_by_id: string | null;
  created_by_name: string | null;
  is_active: boolean;
  my_access: EvaluationProcessMyAccess | null;
  work_groups?: ManagedWorkGroupBrief[];
};

export type EvaluationProcessCreatePayload = {
  name: string;
  required_profile?: string | null;
};

export type EvaluationProcessUpdatePayload = {
  name?: string;
  required_profile?: string | null;
  guideline_id?: string | null;
  applicant_count?: number;
  status?: EvaluationProcessStatus;
  // `results` is absent on purpose: only the pipeline callback writes it.
  is_active?: boolean;
};

export async function listMyEvaluationProcesses(): Promise<
  EvaluationProcess[]
> {
  const res = await fetch(`${PUBLIC_BASE}/me/evaluation-processes`, {
    credentials: "include",
  });
  return res.ok ? ((await res.json()) as EvaluationProcess[]) : [];
}

export async function getMyEvaluationProcess(
  processId: string,
): Promise<EvaluationProcess | null> {
  const res = await fetch(
    `${PUBLIC_BASE}/me/evaluation-processes/${processId}`,
    { credentials: "include" },
  );
  return res.ok ? ((await res.json()) as EvaluationProcess) : null;
}

export async function createMyEvaluationProcess(
  payload: EvaluationProcessCreatePayload,
): Promise<{ ok: boolean; process?: EvaluationProcess; error?: string }> {
  const res = await sendJson(
    `${PUBLIC_BASE}/me/evaluation-processes`,
    "POST",
    payload,
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, process: (await res.json()) as EvaluationProcess };
}

export async function updateMyEvaluationProcess(
  processId: string,
  payload: EvaluationProcessUpdatePayload,
): Promise<{ ok: boolean; process?: EvaluationProcess; error?: string }> {
  const res = await sendJson(
    `${PUBLIC_BASE}/me/evaluation-processes/${processId}`,
    "PATCH",
    payload,
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, process: (await res.json()) as EvaluationProcess };
}

export async function adminListEvaluationProcesses(): Promise<
  EvaluationProcess[]
> {
  const res = await fetch(`${PUBLIC_BASE}/admin/evaluation-processes`, {
    credentials: "include",
  });
  return res.ok ? ((await res.json()) as EvaluationProcess[]) : [];
}

export async function adminGetEvaluationProcess(
  processId: string,
): Promise<EvaluationProcess | null> {
  const res = await fetch(
    `${PUBLIC_BASE}/admin/evaluation-processes/${processId}`,
    { credentials: "include" },
  );
  return res.ok ? ((await res.json()) as EvaluationProcess) : null;
}

export async function adminUpdateEvaluationProcess(
  processId: string,
  payload: EvaluationProcessUpdatePayload,
): Promise<{ ok: boolean; process?: EvaluationProcess; error?: string }> {
  const res = await sendJson(
    `${PUBLIC_BASE}/admin/evaluation-processes/${processId}`,
    "PATCH",
    payload,
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, process: (await res.json()) as EvaluationProcess };
}

/** Prefer admin routes when the viewer has admin process access. */
export async function updateEvaluationProcess(
  process: EvaluationProcess,
  payload: EvaluationProcessUpdatePayload,
): Promise<{ ok: boolean; process?: EvaluationProcess; error?: string }> {
  if (process.my_access === "admin") {
    return adminUpdateEvaluationProcess(process.id, payload);
  }
  return updateMyEvaluationProcess(process.id, payload);
}

/**
 * Starts the curricular evaluation and returns as soon as the pipeline run is
 * queued — the returned process is `in_evaluation`, not `completed`. Results
 * land minutes later, announced by email; `refreshEvaluationProcess` is how
 * the page picks them up.
 *
 * `file` is optional: omit it to re-run a process whose spreadsheet is already
 * stored, which is how a failed run is retried.
 */
export async function evaluateProcess(
  process: EvaluationProcess,
  file?: File | null,
  /**
   * Applicants counted in the browser from `file`. Sent so the number shown
   * before evaluating is the one stored, instead of the backend parsing the
   * same spreadsheet a second time.
   */
  applicantCount?: number | null,
): Promise<{ ok: boolean; process?: EvaluationProcess; error?: string }> {
  const body = new FormData();
  if (file) body.append("file", file);
  if (file && applicantCount != null && Number.isFinite(applicantCount)) {
    body.append("applicant_count", String(Math.max(0, applicantCount)));
  }
  const res = await fetch(`${processApiBase(process)}/evaluate`, {
    method: "POST",
    credentials: "include",
    body,
  });
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  // A new run replaces the previous results.
  invalidateRunCache(process.id);
  return { ok: true, process: (await res.json()) as EvaluationProcess };
}

export type ApplicantsFileProblem = {
  kind:
    | "structure"
    | "missing_section"
    | "missing_column"
    | "invalid_value"
    | "unexpected";
  column: string | null;
  message: string;
  /** Applicants affected, and the first few of them. */
  rows: number;
  examples: {
    row: number;
    applicant_id: string | null;
    value: string | null;
  }[];
};

export type ApplicantsFileValidation = {
  valid: boolean;
  applicant_count: number;
  problems: ApplicantsFileProblem[];
};

/**
 * Runs the spreadsheet through the evaluation pipeline's own parser (no
 * process needed), so what it cannot read is reported before evaluating.
 * Problems come back with `ok: true`; `error` is for a file the backend
 * rejects outright or a request that failed.
 */
export async function validateApplicationsFile(file: File): Promise<{
  ok: boolean;
  validation?: ApplicantsFileValidation;
  error?: string;
}> {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch(
    `${PUBLIC_BASE}/me/evaluation-processes/applications/validate`,
    { method: "POST", credentials: "include", body },
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return {
    ok: true,
    validation: (await res.json()) as ApplicantsFileValidation,
  };
}

/** Re-reads a process through whichever scope the viewer holds on it. */
export async function refreshEvaluationProcess(
  process: EvaluationProcess,
): Promise<EvaluationProcess | null> {
  const res = await fetch(processApiBase(process), {
    credentials: "include",
  });
  return res.ok ? ((await res.json()) as EvaluationProcess) : null;
}

async function triggerBlobDownload(res: Response, fallbackName: string) {
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") || "";
  // `filename*` (RFC 5987) carries the real name; `filename=` is ASCII-only.
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  const plain = /filename="([^"]+)"/i.exec(disposition);
  let filename = plain?.[1] || fallbackName;
  if (encoded?.[1]) {
    try {
      filename = decodeURIComponent(encoded[1]);
    } catch {
      // Keep the ASCII fallback if the header is malformed.
    }
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoking synchronously races the download in Firefox and Safari.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function downloadFromUrl(
  url: string,
  fallbackName: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  await triggerBlobDownload(res, fallbackName);
  return { ok: true };
}

export async function fetchProcessApplicationsBlob(
  process: EvaluationProcess,
): Promise<{ ok: boolean; blob?: Blob; fileName?: string; error?: string }> {
  const res = await fetch(`${processApiBase(process)}/applications/download`, {
    credentials: "include",
  });
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") || "";
  const match = /filename="([^"]+)"/i.exec(disposition);
  const safeName =
    process.name
      .trim()
      .replace(/[^\w.\-]+/g, "_")
      .replace(/^[._-]+|[._-]+$/g, "")
      .slice(0, 80) || "proceso";
  const fileName = match?.[1] || `${safeName}-postulaciones.xls`;
  return { ok: true, blob, fileName };
}

export async function downloadProcessApplications(
  process: EvaluationProcess,
): Promise<{ ok: boolean; error?: string }> {
  const safeName =
    process.name
      .trim()
      .replace(/[^\w.\-]+/g, "_")
      .replace(/^[._-]+|[._-]+$/g, "")
      .slice(0, 80) || "proceso";
  return downloadFromUrl(
    `${processApiBase(process)}/applications/download`,
    `${safeName}-postulaciones.xls`,
  );
}

async function deleteMyEvaluationProcess(
  processId: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(
    `${PUBLIC_BASE}/me/evaluation-processes/${processId}`,
    {
      method: "DELETE",
      credentials: "include",
    },
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true };
}

async function adminDeleteEvaluationProcess(
  processId: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(
    `${PUBLIC_BASE}/admin/evaluation-processes/${processId}`,
    {
      method: "DELETE",
      credentials: "include",
    },
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true };
}

export async function deleteEvaluationProcess(
  process: EvaluationProcess,
): Promise<{ ok: boolean; error?: string }> {
  if (process.my_access === "admin") {
    return adminDeleteEvaluationProcess(process.id);
  }
  return deleteMyEvaluationProcess(process.id);
}
