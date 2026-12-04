"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthContext";
import { getCached, setCached } from "@/lib/client-cache";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  LoadingState,
  Select,
} from "@/components/ui/primitives";

interface AnalyticsData {
  package: { id: string; code: string; name: string; totalKm: number };
  monthlySeries: Array<{
    month: string;
    plannedMonthlyKm: number;
    actualMonthlyKm: number;
    plannedCumulativeKm: number;
    actualCumulativeKm: number;
    varianceKm: number;
  }>;
  layerSummaries: Array<{
    layerId: string;
    layerCode: string;
    layerName: string;
    orderIndex: number;
    plannedToDateKm: number;
    actualKm: number;
    completionPercentage: number;
    delayedDays: number;
    status: "ON_TRACK" | "BEHIND_SCHEDULE" | "AHEAD";
  }>;
}

export default function ProgressAnalyticsPage() {
  const { packages, layers, metadataLoaded } = useAuth();
  const [packageId, setPackageId] = useState("");
  const [layerId, setLayerId] = useState("");
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [allPackagesProgress, setAllPackagesProgress] = useState<any[]>(
    () => getCached<any[]>("progress:all") ?? []
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!packageId && packages.length > 0) {
      setPackageId(packages[0].id);
    } else if (metadataLoaded && packages.length === 0) {
      setLoading(false);
    }
  }, [packages, metadataLoaded, packageId]);

  useEffect(() => {
    let active = true;
    fetch("/api/progress", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((progRes) => {
        if (active && progRes?.packages) {
          setCached("progress:all", progRes.packages);
          setAllPackagesProgress(progRes.packages);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!packageId) return;
    let active = true;
    const cacheKey = `analytics:${packageId}:${layerId || "all"}`;
    const cached = getCached<AnalyticsData>(cacheKey);
    if (cached) {
      setAnalytics(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    const params = new URLSearchParams({ packageId });
    if (layerId) params.set("layerId", layerId);
    fetch(`/api/planning?${params.toString()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d?.package) return;
        setCached(cacheKey, d);
        setAnalytics(d);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [packageId, layerId]);

  return (
    <AppShell
      title="Planned vs Actual Progress Analytics"
      subtitle="Cumulative S-curves, monthly execution trends, and layer-wise schedule delay metrics"
    >
      <div className="space-y-6">
        <Card>
          <CardContent className="flex flex-wrap items-center gap-4 p-4">
            <div className="w-64">
              <Select value={packageId} onChange={(e) => setPackageId(e.target.value)}>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-56">
              <Select value={layerId} onChange={(e) => setLayerId(e.target.value)}>
                <option value="">All 6 Layers Combined</option>
                {layers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </div>
          </CardContent>
        </Card>

        {loading || !analytics ? (
          <LoadingState label="Computing planned vs actual analytics from DB..." />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Planned vs Actual Cumulative Progress (km)</CardTitle>
                  <CardDescription>
                    Actual cumulative kilometres derived strictly from approved segment approval dates
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={analytics.monthlySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis unit=" km" tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="plannedCumulativeKm"
                        name="Planned Cumulative (km)"
                        stroke="#2563eb"
                        strokeWidth={2.5}
                        dot={{ r: 4 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="actualCumulativeKm"
                        name="Actual Approved Cumulative (km)"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        dot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Monthly Progress Trend (km/month)</CardTitle>
                  <CardDescription>Monthly incremental planned target vs actual approved output</CardDescription>
                </CardHeader>
                <CardContent className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.monthlySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis unit=" km" tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="plannedMonthlyKm" name="Planned (km)" fill="#60a5fa" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="actualMonthlyKm" name="Actual Approved (km)" fill="#10b981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            {/* Layer-Wise Comparison & Delay Table */}
            <Card>
              <CardHeader>
                <CardTitle>Layer-Wise Schedule Performance & Delayed Days</CardTitle>
                <CardDescription>
                  Package: {analytics.package.code} ({analytics.package.totalKm} km total length)
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Layer</th>
                        <th className="px-5 py-3">Planned to Date</th>
                        <th className="px-5 py-3">Actual Approved</th>
                        <th className="px-5 py-3">% Completion</th>
                        <th className="px-5 py-3">Delayed Days</th>
                        <th className="px-5 py-3">Schedule Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analytics.layerSummaries.map((row) => (
                        <tr key={row.layerId}>
                          <td className="px-5 py-3 font-semibold text-slate-900">
                            {row.orderIndex}. {row.layerName}
                          </td>
                          <td className="px-5 py-3 font-mono text-xs">{row.plannedToDateKm} km</td>
                          <td className="px-5 py-3 font-mono text-xs font-bold text-emerald-700">
                            {row.actualKm} km
                          </td>
                          <td className="px-5 py-3">{row.completionPercentage}%</td>
                          <td className="px-5 py-3 font-mono text-xs">
                            {row.delayedDays > 0 ? (
                              <span className="font-bold text-red-600">{row.delayedDays} days</span>
                            ) : (
                              <span className="text-slate-500">0 days</span>
                            )}
                          </td>
                          <td className="px-5 py-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                row.status === "AHEAD"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : row.status === "BEHIND_SCHEDULE"
                                    ? "bg-red-50 text-red-700"
                                    : "bg-blue-50 text-blue-700"
                              }`}
                            >
                              {row.status.replace("_", " ")}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* Package-Wise Overview */}
            <Card>
              <CardHeader>
                <CardTitle>Package-Wise Progress Overview</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {allPackagesProgress.map((pkg) => (
                  <div key={pkg.packageId} className="rounded border border-slate-300/80 bg-slate-50/40 p-3.5">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-slate-900">{pkg.packageCode}</p>
                      <span className="text-sm font-bold text-blue-700">
                        {pkg.overallPercentage}%
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">{pkg.packageName}</p>
                    <div className="mt-3 space-y-1.5 text-xs">
                      {pkg.layers.map((l: any) => (
                        <div key={l.layerCode} className="flex justify-between">
                          <span className="text-slate-600">{l.layerName}</span>
                          <span className="font-mono font-semibold">
                            {l.approvedKm} / {pkg.totalPackageKm} km
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
