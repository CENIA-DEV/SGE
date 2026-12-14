/** Shared plumbing for the backend client modules; not re-exported. */

import type { EvaluationProcess } from "./evaluation-processes";

export const PUBLIC_BASE =
  (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000") + "/api/v1";

export type Result = { ok: boolean; error?: string };

/** Sends a JSON body with the session cookie (every mutating call). */
export function sendJson(url: string, method: string, body: unknown) {
  return fetch(url, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function readDetail(res: Response): Promise<string | undefined> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail)) {
      const parts = data.detail
        .map((item: { msg?: string } | string) =>
          typeof item === "string" ? item : item?.msg,
        )
        .filter(Boolean)
        // Pydantic prefixes a model validator's own message with "Value
        // error, "; the rest of the string is copy written for the user.
        .map((msg: string) => msg.replace(/^Value error,\s*/, ""));
      return parts.length ? parts.join(" · ") : undefined;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function processApiBase(process: EvaluationProcess) {
  const scope = process.my_access === "admin" ? "admin" : "me";
  return `${PUBLIC_BASE}/${scope}/evaluation-processes/${process.id}`;
}
