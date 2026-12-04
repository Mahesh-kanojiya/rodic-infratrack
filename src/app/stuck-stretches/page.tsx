"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Clock, PauseCircle } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthContext";
import { getCached, setCached } from "@/lib/client-cache";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  LoadingState,
  Select,
} from "@/components/ui/primitives";
import { formatDateTime, formatDurationHours } from "@/lib/utils";

interface StuckReport {
  stuckNextLayerStretches: Array<{
    id: string;
    packageCode: string;
    packageName: string;
    approvedLayerName: string;
    nextLayerName: string;
    chainageRange: string;
    lengthKm: number;
    relatedRfiId: string;
    relatedRfiNumber: string;
    approvedAt: string;
    waitingDays: number;
    responsibleEngineer: string | null;
    delayStatus: string;
  }>;
  delayedInspectionRfis: Array<{
    id: string;
    rfiId: string;
    rfiNumber: string;
    packageCode: string;
    layerName: string;
    chainageRange: string;
    status: string;
    submittedAt: string;
    waitingHours: number;
    responsibleEngineer: string | null;
    contractorName: string;
    delayStatus: string;
  }>;
  summary: {
    stuckStretchCount: number;
    stuckStretchTotalKm: number;
    delayedRfiCount: number;
  };
}

export default function StuckStretchesPage() {
  const { packages } = useAuth();
  const [packageId, setPackageId] = useState("");
  const [report, setReport] = useState<StuckReport | null>(
    () => getCached<StuckReport>("stuck:all")
  );
  const [loading, setLoading] = useState(!getCached("stuck:all"));

  useEffect(() => {
    let active = true;
    const key = `stuck:${packageId || "all"}`;
    const cached = getCached<StuckReport>(key);
    if (cached) {
      setReport(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    const qs = packageId ? `?packageId=${packageId}` : "";
    fetch(`/api/stuck-stretches${qs}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d?.summary) return;
        setCached(key, d);
        setReport(d);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [packageId]);

  return (
    <AppShell
      title="Stuck Stretches & Delayed Inspections"
      subtitle="Server-side detection of >30-day stalled upper-layer stretches and >48-hour overdue RFI inspections"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="w-64">
            <Select value={packageId} onChange={(e) => setPackageId(e.target.value)}>
              <option value="">All Accessible Packages</option>
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </Select>
          </div>
          {report && (
            <div className="flex flex-wrap gap-3 text-xs">
              <span className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 font-semibold text-orange-800">
                Stuck Stretches (&gt;30d): {report.summary.stuckStretchCount} (
                {report.summary.stuckStretchTotalKm} km)
              </span>
              <span className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 font-semibold text-red-800">
                Overdue Inspections (&gt;48h): {report.summary.delayedRfiCount}
              </span>
            </div>
          )}
        </div>

        {loading || !report ? (
          <LoadingState label="Analyzing corridor delays on server..." />
        ) : (
          <div className="space-y-6">
            {/* Section 1: Lower layer approved >30 days ago, next layer not started */}
            <Card className="border-orange-200">
              <CardHeader className="bg-orange-50/50">
                <CardTitle className="flex items-center gap-2 text-orange-950">
                  <PauseCircle className="h-5 w-5 text-orange-600" />
                  1. Next Construction Layer Not Started (&gt; 30 Days Since Lower Layer Approval)
                </CardTitle>
                <CardDescription>
                  Cleared lower-layer stretches sitting idle for over 30 days without subsequent layer execution
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {report.stuckNextLayerStretches.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      icon={<AlertTriangle className="h-5 w-5" />}
                      title="No stuck stretches detected"
                      description="All approved stretches have progressed within the 30-day window."
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Package</th>
                          <th className="px-4 py-3">Approved → Missing Layer</th>
                          <th className="px-4 py-3">Chainage Range</th>
                          <th className="px-4 py-3">Length</th>
                          <th className="px-4 py-3">Lower Layer RFI</th>
                          <th className="px-4 py-3">Waiting Duration</th>
                          <th className="px-4 py-3">Responsible Engineer</th>
                          <th className="px-4 py-3">Delay Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.stuckNextLayerStretches.map((item) => (
                          <tr key={item.id}>
                            <td className="px-4 py-3 font-semibold text-slate-900">
                              {item.packageCode}
                            </td>
                            <td className="px-4 py-3 text-xs">
                              <span className="font-semibold text-emerald-700">
                                {item.approvedLayerName}
                              </span>{" "}
                              →{" "}
                              <span className="font-semibold text-orange-700">
                                {item.nextLayerName} (Not Started)
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs">{item.chainageRange}</td>
                            <td className="px-4 py-3 text-xs">{item.lengthKm} km</td>
                            <td className="px-4 py-3 font-mono text-xs font-bold text-blue-700">
                              <Link href={`/rfis/${item.relatedRfiId}`} className="hover:underline">
                                {item.relatedRfiNumber}
                              </Link>
                            </td>
                            <td className="px-4 py-3 text-xs font-bold text-orange-700">
                              {item.waitingDays} days
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {item.responsibleEngineer ?? "—"}
                            </td>
                            <td className="px-4 py-3">
                              <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold text-orange-800">
                                STUCK &gt; 30 DAYS
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Section 2: RFIs waiting > 48 hours for inspection */}
            <Card className="border-red-200">
              <CardHeader className="bg-red-50/50">
                <CardTitle className="flex items-center gap-2 text-red-950">
                  <Clock className="h-5 w-5 text-red-600" />
                  2. RFIs Awaiting Inspection (&gt; 48 Hours Since Submission)
                </CardTitle>
                <CardDescription>
                  Submitted or scheduled RFIs exceeding the 48-hour field inspection SLA
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {report.delayedInspectionRfis.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      icon={<Clock className="h-5 w-5" />}
                      title="No overdue inspections"
                      description="All pending RFIs are within the 48-hour inspection SLA."
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">RFI Number</th>
                          <th className="px-4 py-3">Package / Layer</th>
                          <th className="px-4 py-3">Chainage Range</th>
                          <th className="px-4 py-3">Submitted At</th>
                          <th className="px-4 py-3">Waiting Duration</th>
                          <th className="px-4 py-3">Responsible Engineer</th>
                          <th className="px-4 py-3">Delay Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.delayedInspectionRfis.map((item) => (
                          <tr key={item.id}>
                            <td className="px-4 py-3 font-mono text-xs font-bold text-blue-700">
                              <Link href={`/rfis/${item.rfiId}`} className="hover:underline">
                                {item.rfiNumber}
                              </Link>
                            </td>
                            <td className="px-4 py-3 text-xs">
                              <strong>{item.packageCode}</strong> • {item.layerName}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs">{item.chainageRange}</td>
                            <td className="px-4 py-3 text-xs text-slate-500">
                              {formatDateTime(item.submittedAt)}
                            </td>
                            <td className="px-4 py-3 text-xs font-bold text-red-700">
                              {formatDurationHours(item.waitingHours)}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {item.responsibleEngineer ?? "Unassigned (Pending Schedule)"}
                            </td>
                            <td className="px-4 py-3">
                              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
                                OVERDUE &gt; 48H ({item.status})
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
