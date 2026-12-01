"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FilePlus2,
  Layers,
  Route,
  ShieldAlert,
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
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPkgId, setSelectedPkgId] = useState<string>("");

  useEffect(() => {
    fetch("/api/dashboard", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        if (d.packagesProgress?.length > 0) {
          setSelectedPkgId(d.packagesProgress[0].packageId);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const selectedPkg = data?.packagesProgress.find((p) => p.packageId === selectedPkgId);

  return (
    <AppShell
      title="Executive Operations Dashboard"
      subtitle="Live chainage-verified road construction progress, RFI pipeline, and risk alerts"
      actions={
        (user?.role === "CONTRACTOR" || user?.role === "ADMIN") && (
          <Link href="/rfis/new">
            <Button size="sm">
              <FilePlus2 className="h-4 w-4" />
              New RFI
            </Button>
          </Link>
        )
      }
    >
      {loading || !data ? (
        <LoadingState label="Aggregating live corridor metrics..." />
      ) : (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-slate-500">Active Packages</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {data.kpis.totalPackages}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {data.kpis.totalRfis} total RFIs tracked
                  </p>
                </div>
                <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
                  <Route className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-slate-500">Pending Inspection</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {data.kpis.pendingInspectionCount}
                  </p>
                  <p className="mt-1 text-xs text-amber-600">
                    {data.kpis.overdueInspectionsCount} overdue (&gt;48 hrs)
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
                  <Clock className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-slate-500">Approved / Partly Approved</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700">
                    {data.kpis.approvedCount}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {data.kpis.rejectedCount} full rejections
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-slate-500">Stuck & At-Risk Alerts</p>
                  <p className="mt-1 text-2xl font-bold text-orange-600">
                    {data.kpis.stuckStretchesCount + data.kpis.atRiskCount}
                  </p>
                  <p className="mt-1 text-xs text-orange-700">
                    {data.kpis.stuckStretchesCount} stuck (&gt;30d) • {data.kpis.atRiskCount} at-risk
                  </p>
                </div>
                <div className="rounded-xl bg-orange-50 p-3 text-orange-600">
                  <ShieldAlert className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Alert Strip for Stuck Stretches / Overdue Inspections */}
          {(data.kpis.stuckStretchesCount > 0 || data.kpis.overdueInspectionsCount > 0) && (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <p className="text-sm font-semibold text-amber-950">
                    Attention Required: {data.kpis.stuckStretchesCount} Stuck Stretch(es) &{" "}
                    {data.kpis.overdueInspectionsCount} Overdue Inspection(s)
                  </p>
                  <p className="text-xs text-amber-800">
                    Lower layers approved &gt;30 days ago without upper-layer progress or RFIs waiting &gt;48h.
                  </p>
                </div>
              </div>
              <Link href="/stuck-stretches">
                <Button variant="outline" size="sm" className="border-amber-300 bg-white text-amber-900">
                  Inspect Delays
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          )}

          {/* Package Progress & Layer Comparison Chart */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Package Progress Overview</CardTitle>
                  <CardDescription>Computed exclusively from active approved segments</CardDescription>
                </div>
                <Link href="/strip-view" className="text-xs font-semibold text-blue-600 hover:underline">
                  Strip View →
                </Link>
              </CardHeader>
              <CardContent className="space-y-4">
                {data.packagesProgress.map((pkg) => (
                  <div
                    key={pkg.packageId}
                    onClick={() => setSelectedPkgId(pkg.packageId)}
                    className={`cursor-pointer rounded-lg border p-3.5 transition ${
                      selectedPkgId === pkg.packageId
                        ? "border-blue-400 bg-blue-50/40"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{pkg.packageCode}</p>
                        <p className="text-xs text-slate-500">{pkg.packageName}</p>
                      </div>
                      <span className="text-sm font-bold text-blue-700">
                        {pkg.overallPercentage.toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all"
                        style={{ width: `${Math.min(100, pkg.overallPercentage)}%` }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-600">
                      {pkg.layers.map((l) => (
                        <span key={l.layerCode} className="rounded bg-slate-100 px-1.5 py-0.5">
                          {l.layerName}: <strong>{l.approvedKm}</strong>/{pkg.totalPackageKm} km
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>
                    Layer-Wise Progress — {selectedPkg?.packageCode ?? "Package"}
                  </CardTitle>
                  <CardDescription>
                    Approved vs Remaining kilometres across the 6 ordered pavement layers
                  </CardDescription>
                </div>
                <Link href="/analytics" className="text-xs font-semibold text-blue-600 hover:underline">
                  Full Analytics →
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
                        <XAxis dataKey="layerName" tick={{ fontSize: 12 }} />
                        <YAxis unit=" km" tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Legend />
                        <Bar
                          dataKey="approvedKm"
                          name="Approved (km)"
                          stackId="a"
                          fill="#10b981"
                          radius={[0, 0, 0, 0]}
                        />
                        <Bar
                          dataKey="remainingKm"
                          name="Remaining (km)"
                          stackId="a"
                          fill="#cbd5e1"
                          radius={[4, 4, 0, 0]}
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

          {/* Recent RFI Activity */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Recent RFI Activity</CardTitle>
                <CardDescription>Latest Inspection Requests across your assigned corridor packages</CardDescription>
              </div>
              <Link href="/rfis">
                <Button variant="outline" size="sm">
                  <Layers className="h-3.5 w-3.5" />
                  View All RFIs
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">RFI Number</th>
                      <th className="px-5 py-3">Package</th>
                      <th className="px-5 py-3">Layer</th>
                      <th className="px-5 py-3">Chainage</th>
                      <th className="px-5 py-3">Contractor</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentRfis.map((rfi) => (
                      <tr key={rfi.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-blue-700">
                          <Link href={`/rfis/${rfi.id}`} className="hover:underline">
                            {rfi.rfiNumber}
                          </Link>
                        </td>
                        <td className="px-5 py-3 font-medium text-slate-800">{rfi.package.code}</td>
                        <td className="px-5 py-3 text-slate-700">{rfi.layer.name}</td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-700">
                          {formatChainageRangeClient(rfi.startChainage, rfi.endChainage)}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600">{rfi.company.name}</td>
                        <td className="px-5 py-3">
                          <RFIStatusBadge status={rfi.status} isAtRisk={rfi.isAtRisk} />
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-500">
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
