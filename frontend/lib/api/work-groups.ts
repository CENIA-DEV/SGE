import { PUBLIC_BASE, readDetail, sendJson, type Result } from "./client";
import type { EvaluationProcess } from "./evaluation-processes";

export type WorkGroupManager = {
  user_id: string;
  email: string;
  name: string;
  is_superuser: boolean;
};

export type WorkGroup = {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  created_by_id: string | null;
  created_by_name: string | null;
  managers: WorkGroupManager[];
  is_active: boolean;
  member_count: number;
};

export type WorkGroupMember = {
  id: string;
  user_id: string;
  email: string;
  name: string;
  added_at: string;
  added_by_id: string | null;
  added_by_name: string | null;
};

export type WorkGroupDetail = WorkGroup & {
  members: WorkGroupMember[];
};

export type WorkGroupAddMembersResult = {
  added: WorkGroupMember[];
  failed: { email: string; error: string }[];
};

export async function adminListWorkGroups(): Promise<WorkGroup[]> {
  const res = await fetch(`${PUBLIC_BASE}/admin/work-groups`, {
    credentials: "include",
  });
  return res.ok ? ((await res.json()) as WorkGroup[]) : [];
}

export async function adminGetWorkGroup(
  groupId: string,
): Promise<WorkGroupDetail | null> {
  const res = await fetch(`${PUBLIC_BASE}/admin/work-groups/${groupId}`, {
    credentials: "include",
  });
  return res.ok ? ((await res.json()) as WorkGroupDetail) : null;
}

export async function adminCreateWorkGroup(payload: {
  name: string;
  description?: string | null;
  managed_by_ids: string[];
}): Promise<{ ok: boolean; group?: WorkGroupDetail; error?: string }> {
  const res = await sendJson(
    `${PUBLIC_BASE}/admin/work-groups`,
    "POST",
    payload,
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, group: (await res.json()) as WorkGroupDetail };
}

export async function adminUpdateWorkGroup(
  groupId: string,
  payload: {
    name?: string;
    description?: string | null;
    is_active?: boolean;
    managed_by_ids?: string[];
  },
): Promise<{ ok: boolean; group?: WorkGroupDetail; error?: string }> {
  const res = await sendJson(
    `${PUBLIC_BASE}/admin/work-groups/${groupId}`,
    "PATCH",
    payload,
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, group: (await res.json()) as WorkGroupDetail };
}

export async function adminAddWorkGroupMembers(
  groupId: string,
  emails: string[],
): Promise<{
  ok: boolean;
  result?: WorkGroupAddMembersResult;
  error?: string;
}> {
  const res = await sendJson(
    `${PUBLIC_BASE}/admin/work-groups/${groupId}/members`,
    "POST",
    { emails },
  );
  if (!res.ok) return { ok: false, error: await readDetail(res) };
  return { ok: true, result: (await res.json()) as WorkGroupAddMembersResult };
}

export async function adminRemoveWorkGroupMember(
  groupId: string,
  userId: string,
): Promise<Result> {
  const res = await fetch(
    `${PUBLIC_BASE}/admin/work-groups/${groupId}/members/${userId}`,
    {
      method: "DELETE",
      credentials: "include",
    },
  );
  return res.ok ? { ok: true } : { ok: false, error: await readDetail(res) };
}

export async function listMyWorkGroups(): Promise<WorkGroup[]> {
  const res = await fetch(`${PUBLIC_BASE}/me/work-groups`, {
    credentials: "include",
  });
  return res.ok ? ((await res.json()) as WorkGroup[]) : [];
}

export async function getMyWorkGroup(
  groupId: string,
): Promise<WorkGroupDetail | null> {
  const res = await fetch(`${PUBLIC_BASE}/me/work-groups/${groupId}`, {
    credentials: "include",
  });
  return res.ok ? ((await res.json()) as WorkGroupDetail) : null;
}

export async function adminListWorkGroupMemberProcesses(
  groupId: string,
): Promise<EvaluationProcess[]> {
  const res = await fetch(
    `${PUBLIC_BASE}/admin/work-groups/${groupId}/member-processes`,
    { credentials: "include" },
  );
  return res.ok ? ((await res.json()) as EvaluationProcess[]) : [];
}
