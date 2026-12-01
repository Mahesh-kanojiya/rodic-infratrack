"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarRange,
  ClipboardCheck,
  FilePlus2,
  FileText,
  GitBranch,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Route,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { RoleType, useAuth } from "@/components/auth/AuthContext";
import { RoleBadge } from "@/components/rfi/StatusBadge";
import { Button, LoadingState, Modal } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: RoleType[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
  },
  {
    href: "/rfis",
    label: "RFI Register",
    icon: FileText,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
  },
  {
    href: "/rfis/new",
    label: "Create RFI",
    icon: FilePlus2,
    roles: ["ADMIN", "CONTRACTOR"],
  },
  {
    href: "/inspections",
    label: "Inspections",
    icon: ClipboardCheck,
    roles: ["ADMIN", "ENGINEER"],
  },
  {
    href: "/partial-approval",
    label: "Partial Approval",
    icon: GitBranch,
    roles: ["ADMIN", "ENGINEER"],
  },
  {
    href: "/strip-view",
    label: "Chainage Strip",
    icon: Layers,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
  },
  {
    href: "/analytics",
    label: "Progress Analytics",
    icon: BarChart3,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
  },
  {
    href: "/planning",
    label: "Monthly Planning",
    icon: CalendarRange,
    roles: ["ADMIN", "PROJECT_MANAGER"],
  },
  {
    href: "/stuck-stretches",
    label: "Stuck Stretches",
    icon: AlertTriangle,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
  },
  {
    href: "/packages",
    label: "Packages & Layers",
    icon: Route,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
  },
  {
    href: "/notifications",
    label: "Notifications",
    icon: Bell,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
  },
  {
    href: "/audit-logs",
    label: "Audit Logs",
    icon: History,
    roles: ["ADMIN"],
  },
  {
    href: "/users",
    label: "User Management",
    icon: Users,
    roles: ["ADMIN"],
  },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (!user) return;
    fetch("/api/notifications?unreadOnly=true")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.unreadCount === "number") {
          setUnreadCount(data.unreadCount);
        }
      })
      .catch(() => {});
  }, [user, pathname]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoadingState label="Authenticating Rodic InfraTrack session..." />
      </div>
    );
  }

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  async function handleDemoReset() {
    setResetting(true);
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message ?? "Failed to reset demo dataset");
      }
      toast({
        title: "Demo Dataset Reset",
        description: "Rodic panel test dataset restored cleanly.",
        variant: "success",
      });
      setResetModalOpen(false);
      router.refresh();
      window.location.reload();
    } catch (err) {
      toast({
        title: "Reset Failed",
        description: err instanceof Error ? err.message : "Error resetting demo data",
        variant: "error",
      });
    } finally {
      setResetting(false);
    }
  }

  const SidebarContent = (
    <div className="flex h-full flex-col bg-navy-900 text-slate-200">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-white">Rodic InfraTrack</p>
            <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Highway RFI & Progress
            </p>
          </div>
        </Link>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded p-1 text-slate-400 hover:bg-white/10 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNav.map((item) => {
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" &&
              item.href !== "/rfis" &&
              pathname.startsWith(item.href)) ||
            (item.href === "/rfis" &&
              pathname.startsWith("/rfis/") &&
              pathname !== "/rfis/new" &&
              !pathname.endsWith("/partial-approval"));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-300 hover:bg-navy-800 hover:text-white"
              )}
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </span>
              {item.href === "/notifications" && unreadCount > 0 && (
                <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="mb-3 rounded-lg bg-navy-800/80 p-3">
          <p className="truncate text-xs font-semibold text-white">{user.name}</p>
          <p className="truncate text-[11px] text-slate-400">{user.email}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <RoleBadge role={user.role} />
          </div>
          {user.companyName && (
            <p className="mt-1.5 truncate text-[11px] text-blue-300">{user.companyName}</p>
          )}
        </div>
        <button
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{SidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shrink-0">{SidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-slate-900">{title}</h1>
              {subtitle && (
                <p className="truncate text-xs text-slate-500">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {actions}
            {user.role === "ADMIN" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setResetModalOpen(true)}
                title="Restore clean Rodic Panel Demo Dataset"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset Demo</span>
              </Button>
            )}
            <Link
              href="/notifications"
              className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>

      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Reset Demo Dataset?"
        description="This will restore the default packages (PKG-1, PKG-2, PKG-3), demo users, and the exact Rodic Panel Test Scenario (GSB approved 10+000..10+500 & 10+700..11+000; WMM 0.0 km)."
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setResetModalOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" loading={resetting} onClick={handleDemoReset}>
            Confirm Reset
          </Button>
        </div>
      </Modal>
    </div>
  );
}
