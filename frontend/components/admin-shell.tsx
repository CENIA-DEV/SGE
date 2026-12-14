"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ChartColumn,
  ClipboardList,
  LayoutDashboard,
  Network,
  ShieldCheck,
  Users,
} from "lucide-react";
import { AppShell, type NavItem, type ShellUser } from "@/components/app-shell";
import { getMe, type CurrentUser } from "@/lib/api";

const baseAdminNavItems: NavItem[] = [
  {
    href: "/admin",
    label: "Panel de administración",
    icon: LayoutDashboard,
    exact: true,
  },
  { href: "/admin/evaluadores", label: "Evaluadores", icon: Users },
  {
    href: "/admin/administradores",
    label: "Administradores",
    icon: ShieldCheck,
  },
  {
    href: "/admin/grupos-de-trabajo",
    label: "Grupos de trabajo",
    icon: Network,
  },
  {
    href: "/admin/procesos",
    label: "Procesos y resultados",
    icon: ChartColumn,
  },
  { href: "/admin/pautas", label: "Pautas de evaluación", icon: ClipboardList },
];

function canAccessWorkGroups(user: CurrentUser | null): boolean {
  return Boolean(
    user?.is_superuser ||
    user?.can_manage_work_groups ||
    user?.can_view_all_work_groups,
  );
}

export function AdminShell({
  user,
  children,
}: {
  user: ShellUser;
  children: React.ReactNode;
}) {
  const [me, setMe] = useState<CurrentUser | null>(null);

  useEffect(() => {
    getMe().then(setMe);
  }, []);

  const navItems = useMemo(() => {
    if (me === null) return baseAdminNavItems;
    return baseAdminNavItems.filter((item) => {
      if (item.href === "/admin/administradores") return me.is_superuser;
      if (item.href === "/admin/grupos-de-trabajo") {
        return canAccessWorkGroups(me);
      }
      return true;
    });
  }, [me]);

  return (
    <AppShell
      navItems={navItems}
      headerTitle="SGE · Administración"
      user={user}
      profileHref="/admin/perfil"
    >
      {children}
    </AppShell>
  );
}
