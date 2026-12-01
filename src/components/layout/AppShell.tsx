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
  group: "OPERATIONS" | "MONITORING" | "ADMIN";
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Overview",
    icon: LayoutDashboard,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
    group: "OPERATIONS",
  },
  {
    href: "/rfis",
    label: "RFI Register",
    icon: FileText,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
    group: "OPERATIONS",
  },
  {
    href: "/rfis/new",
    label: "New RFI",
    icon: FilePlus2,
    roles: ["ADMIN", "CONTRACTOR"],
    group: "OPERATIONS",
  },
  {
    href: "/inspections",
    label: "Inspections",
    icon: ClipboardCheck,
    roles: ["ADMIN", "ENGINEER"],
    group: "OPERATIONS",
  },
  {
    href: "/partial-approval",
    label: "Partial Approval",
    icon: GitBranch,
    roles: ["ADMIN", "ENGINEER"],
    group: "OPERATIONS",
  },
  {
    href: "/strip-view",
    label: "Chainage Strip",
    icon: Layers,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
    group: "MONITORING",
  },
  {
    href: "/analytics",
    label: "Progress & S-Curve",
    icon: BarChart3,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
    group: "MONITORING",
  },
  {
    href: "/planning",
    label: "Monthly Planning",
    icon: CalendarRange,
    roles: ["ADMIN", "PROJECT_MANAGER"],
    group: "MONITORING",
  },
  {
    href: "/stuck-stretches",
    label: "Delay & Stuck Monitor",
    icon: AlertTriangle,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
    group: "MONITORING",
  },
  {
    href: "/packages",
    label: "Packages & Layers",
    icon: Route,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
    group: "ADMIN",
  },
  {
    href: "/notifications",
    label: "Inbox & Alerts",
    icon: Bell,
    roles: ["ADMIN", "CONTRACTOR", "ENGINEER", "PROJECT_MANAGER"],
    group: "ADMIN",
  },
  {
    href: "/audit-logs",
    label: "Audit Ledger",
    icon: History,
    roles: ["ADMIN"],
    group: "ADMIN",
  },
  {
    href: "/users",
    label: "User Directory",
    icon: Users,
    roles: ["ADMIN"],
    group: "ADMIN",
  },
];

const GROUP_LABELS: Record<NavItem["group"], string> = {
  OPERATIONS: "Field Operations",
  MONITORING: "Monitoring & Analytics",
  ADMIN: "Corridor Governance",
};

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
      <div className="flex min-h-screen items-center justify-center bg-[#f1f3f6]">
        <LoadingState label="Verifying Rodic InfraTrack session..." />
      </div>
    );
  }

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const groups: NavItem["group"][] = ["OPERATIONS", "MONITORING", "ADMIN"];

  async function handleDemoReset() {
    setResetting(true);
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message ?? "Failed to reset demo dataset");
      }
      toast({
        title: "Demo Dataset Restored",
        description: "Rodic panel baseline data reset successfully.",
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
    <div className="flex h-full flex-col border-r border-slate-800 bg-[#111827] text-slate-300">
      {/* Brand Strip */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded border border-amber-400/40 bg-[#1c2536] font-display text-xs font-bold tracking-tight text-amber-400">
            RI
          </div>
          <div>
            <p className="font-display text-[13px] font-bold tracking-tight text-white">
              RODIC INFRATRACK
            </p>
            <p className="font-mono text-[9.5px] uppercase tracking-widest text-slate-400">
              NH Corridor QA / RFI
            </p>
          </div>
        </Link>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3.5">
        {groups.map((grp) => {
          const items = visibleNav.filter((i) => i.group === grp);
          if (items.length === 0) return null;
          return (
            <div key={grp}>
              <p className="mb-1.5 px-2.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                {GROUP_LABELS[grp]}
              </p>
              <div className="space-y-0.5">
                {items.map((item) => {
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
                        "flex items-center justify-between rounded-sm border-l-2 px-2.5 py-2 text-[13px] font-medium transition-colors",
                        active
                          ? "border-amber-400 bg-white/[0.07] text-white"
                          : "border-transparent text-slate-300 hover:bg-white/[0.04] hover:text-white"
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            active ? "text-amber-400" : "text-slate-400"
                          )}
                        />
                        {item.label}
                      </span>
                      {item.href === "/notifications" && unreadCount > 0 && (
                        <span className="rounded bg-red-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          {unreadCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Compact User Profile Footer */}
      <div className="border-t border-slate-800 bg-[#0d131f] p-3">
        <div className="mb-2.5 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-semibold text-white">{user.name}</p>
            <RoleBadge role={user.role} dark />
          </div>
          <p className="truncate font-mono text-[11px] text-slate-400">{user.email}</p>
          {user.companyName && (
            <p className="truncate text-[11px] font-medium text-amber-300/90">
              {user.companyName}
            </p>
          )}
        </div>
        <button
          onClick={logout}
          className="flex w-full items-center justify-center gap-1.5 rounded border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f1f3f6]">
      <aside className="hidden w-60 shrink-0 lg:block">{SidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-60 shrink-0">{SidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-300/90 bg-white">
          <div className="flex items-center justify-between px-4 py-2.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="rounded border border-slate-300 p-1.5 text-slate-700 hover:bg-slate-100 lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate font-display text-[17px] font-bold tracking-tight text-slate-900">
                    {title}
                  </h1>
                </div>
                {subtitle && (
                  <p className="truncate text-xs text-slate-500">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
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
                className="relative flex h-8 w-8 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                title="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded bg-red-600 px-1 font-mono text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-5">{children}</main>
      </div>

      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Reset Demo Dataset?"
        description="Restores PKG-1, PKG-2, PKG-3, demo accounts, and the Rodic Panel Test baseline (GSB approved 10+000..10+500 & 10+700..11+000; WMM 0.000 km)."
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
