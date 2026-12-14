import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { EvaluationRunProvider } from "@/components/evaluation-run-provider";
import { initialsFromName, roleLabel, toRole } from "@/lib/session";
import { getCurrentUser } from "@/lib/session-server";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const currentUser = await getCurrentUser();

  if (!currentUser) redirect("/login");
  if (currentUser.must_complete_profile) redirect("/onboarding");

  const role = toRole(currentUser.role);
  if (role === "admin") redirect("/admin");

  const user = {
    name: currentUser.name,
    initials: initialsFromName(currentUser.name),
    role: roleLabel(role),
  };

  return (
    <AppShell user={user}>
      <EvaluationRunProvider>{children}</EvaluationRunProvider>
    </AppShell>
  );
}
