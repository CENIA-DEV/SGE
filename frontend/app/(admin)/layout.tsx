import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin-shell";
import { EvaluationRunProvider } from "@/components/evaluation-run-provider";
import { initialsFromName, roleLabel, toRole } from "@/lib/session";
import { getCurrentUser } from "@/lib/session-server";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const currentUser = await getCurrentUser();

  if (!currentUser) redirect("/login");
  if (currentUser.must_complete_profile) redirect("/onboarding");

  const role = toRole(currentUser.role);
  if (role !== "admin") redirect("/panel");

  const user = {
    name: currentUser.name,
    initials: initialsFromName(currentUser.name),
    role: `${roleLabel(role)} · SGE`,
  };

  return (
    <AdminShell user={user}>
      <EvaluationRunProvider>{children}</EvaluationRunProvider>
    </AdminShell>
  );
}
