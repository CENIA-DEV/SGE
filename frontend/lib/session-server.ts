import { cookies } from "next/headers";
import type { CurrentUser } from "@/lib/api";

/**
 * Server-side base URL for the backend. Inside docker-compose the Next.js server
 * reaches FastAPI via the service name; locally it falls back to localhost.
 */
const SERVER_BASE =
  (process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    "http://localhost:8000") + "/api/v1";

/**
 * Fetches the current user from the backend, forwarding the request cookies.
 * Returns null if there is no valid session. Server components only.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const cookieHeader = (await cookies()).toString();
  if (!cookieHeader) return null;

  const res = await fetch(`${SERVER_BASE}/users/me`, {
    headers: { cookie: cookieHeader },
    cache: "no-store",
  });

  return res.ok ? ((await res.json()) as CurrentUser) : null;
}
