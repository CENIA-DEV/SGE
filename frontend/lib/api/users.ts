import { PUBLIC_BASE, readDetail, sendJson } from "./client";

export type ManagedWorkGroupBrief = {
  id: string;
  name: string;
};

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  rut: string | null;
  position: string | null;
  institution: string | null;
  unit: string | null;
  phone: string | null;
  can_create_admins: boolean;
  can_create_evaluators: boolean;
  can_manage_admin_status: boolean;
  can_manage_evaluator_status: boolean;
  can_edit_evaluator_profiles: boolean;
  can_manage_work_groups: boolean;
  can_view_all_work_groups: boolean;
  can_view_all_processes: boolean;
  is_active: boolean;
  is_verified: boolean;
  is_superuser: boolean;
  created_at: string | null;
  created_by_id: string | null;
  created_by_name: string | null;
  must_complete_profile: boolean;
  managed_groups?: ManagedWorkGroupBrief[];
  member_groups?: ManagedWorkGroupBrief[];
};

export type PlatformUser = CurrentUser;

export type AdminPermissions = {
  can_create_admins: boolean;
  can_create_evaluators: boolean;
  can_manage_admin_status: boolean;
  can_manage_evaluator_status: boolean;
  can_edit_evaluator_profiles: boolean;
  can_manage_work_groups: boolean;
  can_view_all_work_groups: boolean;
  can_view_all_processes: boolean;
};

export type NewUserPayload = {
  email: string;
  role: "admin" | "evaluador";
  group_id?: string;
} & Partial<AdminPermissions>;

export type ProfileUpdatePayload = {
  name: string;
  rut?: string;
  position?: string;
  institution?: string;
  unit?: string;
  phone?: string;
};

export type CompleteProfilePayload = {
  name: string;
  rut?: string;
  position?: string;
  institution?: string;
  unit?: string;
  phone?: string;
  current_password: string;
  new_password: string;
};

export async function adminCreateUser(
  payload: NewUserPayload,
): Promise<{ ok: boolean; user?: PlatformUser; error?: string }> {
  const res = await sendJson(`${PUBLIC_BASE}/admin/users`, "POST", payload);
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, user: (await res.json()) as PlatformUser };
}

export type BulkCreateResult = {
  created: PlatformUser[];
  failed: { email: string; error: string }[];
};

export async function adminCreateUsersBulk(
  payload: {
    emails: string[];
    role: "admin" | "evaluador";
    group_id?: string;
  } & Partial<AdminPermissions>,
): Promise<{ ok: boolean; result?: BulkCreateResult; error?: string }> {
  const res = await sendJson(
    `${PUBLIC_BASE}/admin/users/bulk`,
    "POST",
    payload,
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, result: (await res.json()) as BulkCreateResult };
}

export async function adminGetUser(
  userId: string,
): Promise<PlatformUser | null> {
  const res = await fetch(`${PUBLIC_BASE}/admin/users/${userId}`, {
    credentials: "include",
  });
  return res.ok ? ((await res.json()) as PlatformUser) : null;
}

/** Peer profile for side sheet (works for evaluators and admins). */
export async function getUserProfile(
  userId: string,
): Promise<PlatformUser | null> {
  const res = await fetch(`${PUBLIC_BASE}/me/users/${userId}`, {
    credentials: "include",
  });
  if (res.ok) return (await res.json()) as PlatformUser;
  return adminGetUser(userId);
}

export async function adminListUsers(
  role?: "admin" | "evaluador",
  options?: { forGroupAssignment?: boolean },
): Promise<PlatformUser[]> {
  const url = new URL(`${PUBLIC_BASE}/admin/users`);
  if (role) url.searchParams.set("role", role);
  if (options?.forGroupAssignment) {
    url.searchParams.set("for_group_assignment", "true");
  }
  const res = await fetch(url.toString(), { credentials: "include" });
  return res.ok ? ((await res.json()) as PlatformUser[]) : [];
}

export async function adminSetUserStatus(
  userId: string,
  isActive: boolean,
): Promise<{ ok: boolean; user?: PlatformUser; error?: string }> {
  const res = await sendJson(
    `${PUBLIC_BASE}/admin/users/${userId}/status`,
    "PATCH",
    { is_active: isActive },
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, user: (await res.json()) as PlatformUser };
}

export async function adminUpdatePermissions(
  userId: string,
  permissions: AdminPermissions,
): Promise<{ ok: boolean; user?: PlatformUser; error?: string }> {
  const res = await sendJson(
    `${PUBLIC_BASE}/admin/users/${userId}/permissions`,
    "PATCH",
    permissions,
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, user: (await res.json()) as PlatformUser };
}

export async function adminUpdateUserProfile(
  userId: string,
  payload: ProfileUpdatePayload,
): Promise<{ ok: boolean; user?: PlatformUser; error?: string }> {
  const res = await sendJson(
    `${PUBLIC_BASE}/admin/users/${userId}/profile`,
    "PATCH",
    payload,
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, user: (await res.json()) as PlatformUser };
}
