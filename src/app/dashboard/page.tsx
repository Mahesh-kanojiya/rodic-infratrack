"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  FilePlus2,
  Layers,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthContext";
import { getCached, setCached } from "@/lib/client-cache";
import { RFIStatusBadge } from "@/components/rfi/StatusBadge";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  LoadingState,
} from "@/components/ui/primitives";
import { formatChainageRangeClient } from "@/lib/chainage-client";
import { formatDateTime } from "@/lib/utils";

interface DashboardData {
  kpis: {
    totalPackages: number;
    totalRfis: number;
    pendingInspectionCount: number;
    approvedCount: number;
    rejectedCount: number;
    atRiskCount: number;
    stuckStretchesCount: number;
    overdueInspectionsCount: number;
  };
  packagesProgress: Array<{
    packageId: string;
    packageCode: string;
    packageName: string;
    totalPackageKm: number;
    overallPercentage: number;
    layers: Array<{
      layerCode: string;
      layerName: string;
      approvedKm: number;
      remainingKm: number;
      percentageCompleted: number;
    }>;
  }>;
  recentRfis: Array<{
    id: string;
    rfiNumber: string;
    status: string;
    isAtRisk: boolean;
    startChainage: number;
    endChainage: number;
    updatedAt: string;
    package: { code: string; name: string };
    layer: { code: string; name: string };
    company: { name: string };
  }>;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const initialCached = getCached<DashboardData>("dashboard");
  const [data, setData] = useState<DashboardData | null>(initialCached);
  const [loading, setLoading] = useState(!initialCached);
  const [selectedPkgId, setSelectedPkgId] = useState<string>(
    initialCached?.packagesProgress?.[0]?.packageId ?? ""
  );

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d?.kpis) return;
        setCached("dashboard", d);
        setData(d);
        setSelectedPkgId((prev) => prev || d.packagesProgress?.[0]?.packageId || "");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedPkg = data?.packagesProgress.find((p) => p.packageId === selectedPkgId);

  return (
    <AppShell
      title="Corridor Operations Overview"
      subtitle="Live chainage-verified progress, inspection queues, and schedule risk telemetry"
      actions={
        (user?.role === "CONTRACTOR" || user?.role === "ADMIN") && (
          <Link href="/rfis/new">
            <Button size="sm">
              <FilePlus2 className="h-3.5 w-3.5" />
              New RFI
            </Button>
          </Link>
        )
      }
    >
      {loading || !data ? (
        <LoadingState label="Loading corridor operations summary..." />
      ) : (
        <div className="space-y-5">
          {/* Engineering Ledger KPI Strip */}
          <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-md border border-slate-300/90 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
            <div className="border-t-2 border-t-blue-700 p-4 sm:border-t-2">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Active Packages
              </p>
              <div className="mt-1.5 flex items-baseline justify-between">
                <p className="font-display text-2xl font-bold tabular-nums text-slate-900">
                  {data.kpis.totalPackages}
                </p>
                <span className="font-mono text-xs tabular-nums text-slate-500">
                  {data.kpis.totalRfis} RFIs logged
                </span>
              </div>
            </div>

            <div className="border-t-2 border-t-amber-500 p-4">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Pending Inspection
              </p>
              <div className="mt-1.5 flex items-baseline justify-between">
                <p className="font-display text-2xl font-bold tabular-nums text-slate-900">
                  {data.kpis.pendingInspectionCount}
                </p>
                <span className="font-mono text-xs tabular-nums text-amber-700">
                  {data.kpis.overdueInspectionsCount} overdue (&gt;48h)
                </span>
              </div>
            </div>

            <div className="border-t-2 border-t-emerald-600 p-4">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Approved / Partial RFIs
              </p>
              <div className="mt-1.5 flex items-baseline justify-between">
                <p className="font-display text-2xl font-bold tabular-nums text-emerald-700">
                  {data.kpis.approvedCount}
                </p>
                <span className="font-mono text-xs tabular-nums text-slate-500">
                  {data.kpis.rejectedCount} rejected
                </span>
              </div>
            </div>

            <div className="border-t-2 border-t-orange-600 p-4">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Stuck &amp; At-Risk Alerts
              </p>
              <div className="mt-1.5 flex items-baseline justify-between">
                <p className="font-display text-2xl font-bold tabular-nums text-orange-700">
                  {data.kpis.stuckStretchesCount + data.kpis.atRiskCount}
                </p>
                <span className="font-mono text-xs tabular-nums text-orange-700">
                  {data.kpis.stuckStretchesCount} stuck • {data.kpis.atRiskCount} at-risk
                </span>
              </div>
            </div>
          </div>

          {/* Delay Notice Strip */}
          {(data.kpis.stuckStretchesCount > 0 || data.kpis.overdueInspectionsCount > 0) && (
            <div className="flex flex-col justify-between gap-3 rounded-md border border-amber-300 bg-amber-50/90 px-4 py-3 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="text-xs">
                  <span className="font-bold text-amber-950">
                    Schedule Exceptions Detected:
                  </span>{" "}
                  <span className="text-amber-900">
                    {data.kpis.stuckStretchesCount} unstarted upper-layer stretch(es) (&gt;30 days) and{" "}
                    {data.kpis.overdueInspectionsCount} RFI inspection(s) exceeding 48-hour SLA.
                  </span>
                </div>
              </div>
              <Link href="/stuck-stretches">
                <Button variant="outline" size="sm" className="border-amber-400 bg-white text-amber-950">
                  Review Delays
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          )}

          {/* Package Ledger & Layer Chart */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Package Execution Summary</CardTitle>
                  <CardDescription>Click a package to inspect layer breakdown</CardDescription>
                </div>
                <Link href="/strip-view" className="font-mono text-xs font-semibold text-blue-700 hover:underline">
                  Strip View →
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-slate-200 p-0">
                {data.packagesProgress.map((pkg) => {
                  const isSelected = selectedPkgId === pkg.packageId;
                  return (
                    <div
                      key={pkg.packageId}
                      onClick={() => setSelectedPkgId(pkg.packageId)}
                      className={`cursor-pointer border-l-2 p-4 transition ${
                        isSelected
                          ? "border-l-blue-700 bg-blue-50/40"
                          : "border-l-transparent hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-mono text-xs font-bold text-slate-900">
                            {pkg.packageCode}
                          </span>
                          <p className="text-xs text-slate-600">{pkg.packageName}</p>
                        </div>
                        <span className="font-mono text-sm font-bold tabular-nums text-blue-800">
                          {pkg.overallPercentage.toFixed(1)}%
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-sm bg-slate-200">
                        <div
                          className="h-full bg-blue-700 transition-all"
                          style={{ width: `${Math.min(100, pkg.overallPercentage)}%` }}
                        />
                      </div>
                      <div className="mt-2.5 grid grid-cols-3 gap-1.5 font-mono text-[10.5px] tabular-nums text-slate-600">
                        {pkg.layers.map((l) => (
                          <div
                            key={l.layerCode}
                            className="flex items-center justify-between rounded-sm border border-slate-200 bg-white px-1.5 py-0.5"
                          >
                            <span>{l.layerName}</span>
                            <strong className="text-slate-900">{l.approvedKm}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>
                    Layer Completion — {selectedPkg?.packageCode ?? "Package"}
                  </CardTitle>
                  <CardDescription>
                    Approved vs Remaining km across 6 ordered pavement layers
                  </CardDescription>
                </div>
                <Link href="/analytics" className="font-mono text-xs font-semibold text-blue-700 hover:underline">
                  S-Curve Analytics →
                </Link>
              </CardHeader>
              <CardContent>
                {selectedPkg ? (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={selectedPkg.layers}
                        margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="layerName" tick={{ fontSize: 11, fill: "#334155" }} />
                        <YAxis unit=" km" tick={{ fontSize: 11, fill: "#334155" }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: "12px" }} />
                        <Bar
                          dataKey="approvedKm"
                          name="Approved (km)"
                          stackId="a"
                          fill="#059669"
                        />
                        <Bar
                          dataKey="remainingKm"
                          name="Remaining (km)"
                          stackId="a"
                          fill="#cbd5e1"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No packages available.</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Recent RFI Log Table */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Recent RFI Activity</CardTitle>
                <CardDescription>Latest inspection submissions and decisions</CardDescription>
              </div>
              <Link href="/rfis">
                <Button variant="outline" size="sm">
                  <Layers className="h-3.5 w-3.5" />
                  Full Register
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-slate-200 bg-slate-100/80 font-mono text-[10.5px] uppercase tracking-wider text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">RFI Number</th>
                      <th className="px-4 py-2.5">Package</th>
                      <th className="px-4 py-2.5">Layer</th>
                      <th className="px-4 py-2.5">Chainage</th>
                      <th className="px-4 py-2.5">Contractor</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {data.recentRfis.map((rfi) => (
                      <tr key={rfi.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono text-xs font-bold text-blue-700">
                          <Link href={`/rfis/${rfi.id}`} className="hover:underline">
                            {rfi.rfiNumber}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-800">
                          {rfi.package.code}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-700">{rfi.layer.name}</td>
                        <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-800">
                          {formatChainageRangeClient(rfi.startChainage, rfi.endChainage)}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">{rfi.company.name}</td>
                        <td className="px-4 py-2.5">
                          <RFIStatusBadge status={rfi.status} isAtRisk={rfi.isAtRisk} />
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] tabular-nums text-slate-500">
                          {formatDateTime(rfi.updatedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
