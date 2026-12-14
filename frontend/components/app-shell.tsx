"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ChartColumn,
  ChevronDown,
  ClipboardList,
  Home,
  LogOut,
  type LucideIcon,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { AppFooter } from "@/components/app-footer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { logout } from "@/lib/api";

const SIDEBAR_KEY = "sge-sidebar-open";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Match the route exactly instead of by prefix (useful for index routes). */
  exact?: boolean;
};

export type ShellUser = {
  name: string;
  initials: string;
  role: string;
};

const defaultNavItems: NavItem[] = [
  { href: "/panel", label: "Panel del evaluador", icon: Home },
  { href: "/procesos", label: "Procesos de evaluación", icon: ChartColumn },
  { href: "/pautas", label: "Pautas de evaluación", icon: ClipboardList },
  { href: "/grupo-de-trabajo", label: "Grupo de trabajo", icon: Users },
];

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function navItemClass(active: boolean, withLabel: boolean) {
  return cn(
    "flex cursor-pointer items-center overflow-hidden rounded-md text-sm font-medium transition-colors",
    withLabel ? "gap-3 px-3 py-2.5" : "justify-center px-0 py-2.5",
    active
      ? "bg-[var(--gob-primario-darken-2)] text-white"
      : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
  );
}

export function AppShell({
  children,
  navItems = defaultNavItems,
  headerTitle = "SGE · Evaluaciones",
  user,
  profileHref = "/perfil",
}: {
  children: React.ReactNode;
  navItems?: NavItem[];
  headerTitle?: string;
  user: ShellUser;
  profileHref?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSignOut = async () => {
    await logout();
    router.push("/login");
    router.refresh();
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      const stored = localStorage.getItem(SIDEBAR_KEY);
      if (stored !== null) setOpen(stored === "true");
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const toggleSidebar = () => {
    setOpen((prev) => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_KEY, String(next));
      return next;
    });
  };

  const desktopNav = navItems.map((item) => {
    const active = isActive(pathname, item);
    const Icon = item.icon;
    const className = navItemClass(active, open);

    const link = (
      <Link key={item.href} href={item.href} className={className}>
        <Icon className="size-5 shrink-0" strokeWidth={2.25} />
        {open && (
          <span className="min-w-0 leading-snug break-words">{item.label}</span>
        )}
      </Link>
    );

    if (open) return link;

    return (
      <Tooltip key={item.href}>
        <TooltipTrigger
          render={<Link href={item.href} className={className} />}
        >
          <Icon className="size-5 shrink-0" strokeWidth={2.25} />
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={8}>
          {item.label}
        </TooltipContent>
      </Tooltip>
    );
  });

  const mobileNavLinks = navItems.map((item) => {
    const active = isActive(pathname, item);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        className={navItemClass(active, true)}
        onClick={() => setMobileOpen(false)}
      >
        <Icon className="size-5 shrink-0" strokeWidth={2.25} />
        <span className="min-w-0 leading-snug break-words">{item.label}</span>
      </Link>
    );
  });

  const toggleButton = (
    <button
      type="button"
      onClick={toggleSidebar}
      className={cn(
        "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground flex w-full cursor-pointer items-center rounded-md text-sm font-medium transition-colors",
        open ? "gap-3 px-3 py-2" : "justify-center py-2.5",
      )}
      aria-label={open ? "Cerrar menú" : "Abrir menú"}
    >
      {open ? (
        <>
          <PanelLeftClose className="size-5 shrink-0" strokeWidth={2.25} />
          <span>Cerrar menú</span>
        </>
      ) : (
        <PanelLeftOpen className="size-5 shrink-0" strokeWidth={2.25} />
      )}
    </button>
  );

  return (
    <TooltipProvider delay={0}>
      <div className="bg-surface flex h-svh overflow-hidden">
        {/* Desktop sidebar */}
        <aside
          className={cn(
            "bg-sidebar text-sidebar-foreground hidden h-full shrink-0 flex-col overflow-hidden transition-[width] duration-300 ease-out lg:flex",
            open ? "w-64" : "w-[4.5rem]",
          )}
        >
          <div
            className="border-sidebar-border h-16 shrink-0 border-b"
            aria-hidden
          />

          <nav
            className={cn(
              "min-h-0 flex-1 space-y-1 overflow-x-hidden overflow-y-auto py-3",
              open ? "px-3" : "px-2",
            )}
          >
            {desktopNav}
          </nav>

          <div
            className={cn(
              "border-sidebar-border flex h-[var(--app-footer-height)] shrink-0 items-center overflow-hidden border-t",
              open ? "px-3" : "px-2",
            )}
          >
            {open ? (
              toggleButton
            ) : (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      onClick={toggleSidebar}
                      className="text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground flex w-full cursor-pointer items-center justify-center rounded-md py-2.5 text-sm font-medium transition-colors"
                      aria-label="Abrir menú"
                    />
                  }
                >
                  <PanelLeftOpen
                    className="size-5 shrink-0"
                    strokeWidth={2.25}
                  />
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  Abrir menú
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </aside>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent
            side="left"
            showCloseButton={false}
            className="bg-sidebar text-sidebar-foreground w-[min(100%,18rem)] gap-0 border-0 p-0 sm:max-w-xs"
          >
            <div className="border-sidebar-border flex h-16 items-center justify-between border-b px-4">
              <SheetTitle className="text-sidebar-foreground text-sm font-semibold">
                Menú
              </SheetTitle>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="text-sidebar-foreground/80 hover:bg-sidebar-accent/60 flex size-9 cursor-pointer items-center justify-center rounded-md transition-colors"
                aria-label="Cerrar menú"
              >
                <X className="size-5" strokeWidth={2.25} />
              </button>
            </div>
            <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
              {mobileNavLinks}
            </nav>
          </SheetContent>
        </Sheet>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden">
          <header className="border-border bg-card sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b px-4 sm:px-6 md:px-8">
            <div className="gov-stripe absolute inset-x-0 top-0 h-1" />

            <div className="flex min-w-0 items-center gap-3">
              <BrandLogo size={32} />
              <div className="min-w-0">
                <p className="text-muted-foreground truncate text-[10px] tracking-widest uppercase">
                  SGE
                </p>
                <p className="text-foreground truncate text-sm font-semibold">
                  {headerTitle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <ThemeToggle />

              <DropdownMenu>
                <DropdownMenuTrigger className="hover:bg-accent flex h-9 cursor-pointer items-center gap-2 rounded-md pr-2 pl-1 text-left">
                  <div className="bg-primary text-primary-foreground flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold">
                    {user.initials}
                  </div>
                  <div className="hidden text-xs leading-tight sm:block">
                    <p className="text-foreground font-medium">{user.name}</p>
                    <p className="text-muted-foreground">{user.role}</p>
                  </div>
                  <ChevronDown className="text-muted-foreground h-3.5 w-3.5" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Mi cuenta</DropdownMenuLabel>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="cursor-pointer"
                    render={<Link href={profileHref} />}
                  >
                    <UserRound className="mr-2 h-4 w-4" />
                    Perfil
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="cursor-pointer"
                    onClick={handleSignOut}
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Cerrar sesión
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          {/* Mobile / tablet: menu button below the navbar */}
          <div className="border-border bg-card flex items-center border-b px-4 py-2 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="text-foreground hover:bg-accent inline-flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium transition-colors"
              aria-label="Abrir menú"
            >
              <Menu className="size-5" strokeWidth={2.25} />
              <span>Menú</span>
            </button>
          </div>

          <main className="min-h-0 flex-1 overflow-y-auto">
            <div className="flex min-h-full flex-col">
              <div className="gob-container flex-1 py-8">{children}</div>
              <AppFooter className="mt-auto shrink-0" />
            </div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
