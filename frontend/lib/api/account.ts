import { PUBLIC_BASE, readDetail, sendJson, type Result } from "./client";
import type {
  CompleteProfilePayload,
  CurrentUser,
  ProfileUpdatePayload,
} from "./users";

export const AUTH_COOKIE = "sge_auth";

export async function login(email: string, password: string): Promise<Result> {
  // fastapi-users login expects OAuth2 form fields (username/password).
  const body = new URLSearchParams({ username: email, password });
  const res = await fetch(`${PUBLIC_BASE}/auth/login`, {
    method: "POST",
    body,
    credentials: "include",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  return res.ok ? { ok: true } : { ok: false, error: await readDetail(res) };
}

export async function logout(): Promise<void> {
  await fetch(`${PUBLIC_BASE}/auth/logout`, {
    method: "POST",
    credentials: "include",
  });
}

export async function getMe(): Promise<CurrentUser | null> {
  const res = await fetch(`${PUBLIC_BASE}/users/me`, {
    credentials: "include",
  });
  return res.ok ? ((await res.json()) as CurrentUser) : null;
}

export async function forgotPassword(email: string): Promise<void> {
  await sendJson(`${PUBLIC_BASE}/auth/forgot-password`, "POST", { email });
}

export async function resetPassword(
  token: string,
  password: string,
): Promise<Result> {
  const res = await sendJson(`${PUBLIC_BASE}/auth/reset-password`, "POST", {
    token,
    password,
  });
  return res.ok ? { ok: true } : { ok: false, error: await readDetail(res) };
}

export async function updateOwnProfile(
  payload: ProfileUpdatePayload,
): Promise<{ ok: boolean; user?: CurrentUser; error?: string }> {
  const res = await sendJson(`${PUBLIC_BASE}/auth/profile`, "PATCH", payload);
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, user: (await res.json()) as CurrentUser };
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<Result> {
  const res = await sendJson(`${PUBLIC_BASE}/auth/change-password`, "POST", {
    current_password: currentPassword,
    new_password: newPassword,
  });
  return res.ok ? { ok: true } : { ok: false, error: await readDetail(res) };
}

export async function completeProfile(
  payload: CompleteProfilePayload,
): Promise<{ ok: boolean; user?: CurrentUser; error?: string }> {
  const res = await sendJson(
    `${PUBLIC_BASE}/auth/complete-profile`,
    "POST",
    payload,
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, user: (await res.json()) as CurrentUser };
}
