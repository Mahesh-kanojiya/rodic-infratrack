"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Layers, ZoomIn, ZoomOut, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RFIStatusBadge } from "@/components/rfi/StatusBadge";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  LoadingState,
  Select,
} from "@/components/ui/primitives";
import {
  formatChainageClient,
  formatChainageRangeClient,
  formatLengthKm,
} from "@/lib/chainage-client";
import { formatDateTime } from "@/lib/utils";

type StripStatus = "APPROVED" | "UNDER_INSPECTION" | "REJECTED" | "AT_RISK" | "NOT_STARTED";

interface StripSegment {
  id: string;
  packageId: string;
  packageCode: string;
  layerId: string;
  layerCode: string;
  layerName: string;
  startChainage: number;
  endChainage: number;
  status: StripStatus;
  relatedRfis: Array<{
    id: string;
    rfiNumber: string;
    status: string;
    isAtRisk: boolean;
    atRiskReason: string | null;
    contractor: string;
    engineer: string | null;
    submittedAt: string | null;
    inspectedAt: string | null;
    decidedAt: string | null;
    rejectionReason: string | null;
  }>;
  approvalDetails: Array<{
    id: string;
    status: string;
    approvedBy: string;
    approvedAt: string;
    revokedBy: string | null;
    revokedAt: string | null;
    revocationReason: string | null;
  }>;
  rejectionDetails: Array<{
    id: string;
    reason: string;
    rejectedBy: string;
    rejectedAt: string;
  }>;
}

interface StripResponse {
  package: {
    id: string;
    code: string;
    name: string;
    startChainage: number;
    endChainage: number;
  };
  layers: Array<{
    layerId: string;
    layerCode: string;
    layerName: string;
    orderIndex: number;
    segments: StripSegment[];
  }>;
}

const STATUS_BG: Record<StripStatus, string> = {
  APPROVED: "bg-emerald-500 hover:bg-emerald-600",
  UNDER_INSPECTION: "bg-blue-500 hover:bg-blue-600",
  REJECTED: "bg-red-500 hover:bg-red-600",
  AT_RISK: "bg-orange-500 hover:bg-orange-600",
  NOT_STARTED: "bg-slate-200 hover:bg-slate-300",
};

const STATUS_LABEL: Record<StripStatus, string> = {
  APPROVED: "Approved",
  UNDER_INSPECTION: "Under Inspection",
  REJECTED: "Rejected",
  AT_RISK: "At Risk",
  NOT_STARTED: "Not Started",
};

export default function ChainageStripViewPage() {
  const [packages, setPackages] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [packageId, setPackageId] = useState("");
  const [strip, setStrip] = useState<StripResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSeg, setSelectedSeg] = useState<StripSegment | null>(null);
  const [zoomWindow, setZoomWindow] = useState<[number, number] | null>(null);

  useEffect(() => {
    fetch("/api/packages")
      .then((r) => r.json())
      .then((d) => {
        const list = d.packages ?? [];
        setPackages(list);
        if (list.length > 0) setPackageId(list[0].id);
        else setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!packageId) return;
    setLoading(true);
    setSelectedSeg(null);
    fetch(`/api/strip-view?packageId=${packageId}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: StripResponse) => {
        setStrip(d);
        setZoomWindow([d.package.startChainage, d.package.endChainage]);
      })
      .finally(() => setLoading(false));
  }, [packageId]);

  const viewStart = zoomWindow?.[0] ?? strip?.package.startChainage ?? 0;
  const viewEnd = zoomWindow?.[1] ?? strip?.package.endChainage ?? 20000;
  const viewSpan = Math.max(1, viewEnd - viewStart);

  const ticks = Array.from({ length: 6 }, (_, i) =>
    Math.round(viewStart + (viewSpan * i) / 5)
  );

  function zoomToPanelFocus() {
    if (!strip) return;
    if (strip.package.startChainage <= 10000 && strip.package.endChainage >= 11500) {
      setZoomWindow([9500, 11500]);
    } else {
      const mid = Math.round((strip.package.startChainage + strip.package.endChainage) / 2);
      setZoomWindow([
        Math.max(strip.package.startChainage, mid - 2000),
        Math.min(strip.package.endChainage, mid + 2000),
      ]);
    }
  }

  return (
    <AppShell
      title="Interactive Chainage Strip View"
      subtitle="Database-generated proportional corridor map across all 6 construction layers"
    >
      <div className="space-y-5">
        <Card>
          <CardContent className="flex flex-col justify-between gap-4 p-4 md:flex-row md:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-64">
                <Select value={packageId} onChange={(e) => setPackageId(e.target.value)}>
                  {packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </Select>
              </div>
              {strip && (
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={zoomToPanelFocus}>
                    <ZoomIn className="h-3.5 w-3.5" />
                    Focus 9+500–11+500
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setZoomWindow([strip.package.startChainage, strip.package.endChainage])
                    }
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                    Full Package
                  </Button>
                </div>
              )}
            </div>

            {/* Status Legend */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {(Object.keys(STATUS_LABEL) as StripStatus[]).map((st) => (
                <div key={st} className="flex items-center gap-1.5">
                  <span className={`h-3 w-3 rounded-sm ${STATUS_BG[st].split(" ")[0]}`} />
                  <span className="font-medium text-slate-700">{STATUS_LABEL[st]}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {loading || !strip ? (
          <LoadingState label="Rendering proportional layer strip from database segments..." />
        ) : (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <Card className={selectedSeg ? "xl:col-span-8" : "xl:col-span-12"}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-blue-600" />
                    {strip.package.code} — {strip.package.name}
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    Viewing {formatChainageRangeClient(viewStart, viewEnd)}
                  </span>
                </CardTitle>
                <CardDescription>
                  Click any segment to inspect RFI numbers, dates, contractor, engineer, and approval/rejection details.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Chainage Axis Ruler */}
                <div className="ml-32 flex justify-between border-b border-slate-200 pb-1.5 font-mono text-[11px] font-semibold text-slate-500">
                  {ticks.map((t, i) => (
                    <span key={i}>{formatChainageClient(t)}</span>
                  ))}
                </div>

                {/* 6 Layer Rows (render top-down or bottom-up: 6. BC down to 1. Embankment, or 1..6) */}
                <div className="space-y-3">
                  {strip.layers.map((layer) => (
                    <div key={layer.layerId} className="flex items-center gap-3">
                      <div className="w-28 shrink-0 text-right">
                        <p className="text-xs font-bold text-slate-900">
                          {layer.orderIndex}. {layer.layerName}
                        </p>
                        <p className="text-[10px] text-slate-400">{layer.layerCode}</p>
                      </div>

                      <div className="relative h-9 flex-1 overflow-hidden rounded-md border border-slate-300 bg-slate-100">
                        {layer.segments.map((seg) => {
                          const visStart = Math.max(viewStart, seg.startChainage);
                          const visEnd = Math.min(viewEnd, seg.endChainage);
                          if (visStart >= visEnd) return null;

                          const leftPct = ((visStart - viewStart) / viewSpan) * 100;
                          const widthPct = ((visEnd - visStart) / viewSpan) * 100;
                          const isSelected = selectedSeg?.id === seg.id;

                          return (
                            <button
                              key={seg.id}
                              type="button"
                              onClick={() => setSelectedSeg(seg)}
                              title={`${layer.layerName}: ${formatChainageRangeClient(seg.startChainage, seg.endChainage)} — ${STATUS_LABEL[seg.status]}`}
                              style={{
                                left: `${leftPct}%`,
                                width: `${Math.max(widthPct, 0.4)}%`,
                              }}
                              className={`absolute top-0 h-full border-r border-white/60 transition ${
                                STATUS_BG[seg.status]
                              } ${isSelected ? "ring-2 ring-slate-900 ring-inset z-10" : ""}`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Detail Drawer Panel */}
            {selectedSeg && (
              <Card className="xl:col-span-4">
                <CardHeader className="flex flex-row items-start justify-between">
                  <div>
                    <CardTitle className="text-base">
                      {selectedSeg.packageCode} — {selectedSeg.layerName}
                    </CardTitle>
                    <CardDescription className="font-mono">
                      {formatChainageRangeClient(selectedSeg.startChainage, selectedSeg.endChainage)} (
                      {formatLengthKm(selectedSeg.startChainage, selectedSeg.endChainage)})
                    </CardDescription>
                  </div>
                  <button
                    onClick={() => setSelectedSeg(null)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                    <span className="font-semibold text-slate-600">Segment Status</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white ${
                        STATUS_BG[selectedSeg.status].split(" ")[0]
                      } ${selectedSeg.status === "NOT_STARTED" ? "!text-slate-800" : ""}`}
                    >
                      {STATUS_LABEL[selectedSeg.status]}
                    </span>
                  </div>

                  {selectedSeg.relatedRfis.length === 0 ? (
                    <p className="text-slate-500">
                      No RFIs have been raised for this chainage segment yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <p className="font-bold uppercase tracking-wider text-slate-500">
                        Related RFIs
                      </p>
                      {selectedSeg.relatedRfis.map((rfi) => (
                        <div key={rfi.id} className="space-y-1.5 rounded-lg border border-slate-200 p-3">
                          <div className="flex items-center justify-between">
                            <Link
                              href={`/rfis/${rfi.id}`}
                              className="font-mono font-bold text-blue-700 hover:underline"
                            >
                              {rfi.rfiNumber}
                            </Link>
                            <RFIStatusBadge status={rfi.status} isAtRisk={rfi.isAtRisk} />
                          </div>
                          <p className="text-slate-600">Contractor: {rfi.contractor}</p>
                          <p className="text-slate-600">Engineer: {rfi.engineer ?? "Unassigned"}</p>
                          <p className="text-slate-500">Submitted: {formatDateTime(rfi.submittedAt)}</p>
                          <p className="text-slate-500">Inspected: {formatDateTime(rfi.inspectedAt)}</p>
                          {rfi.atRiskReason && (
                            <p className="rounded bg-orange-50 p-1.5 text-orange-900">
                              <strong>At-Risk:</strong> {rfi.atRiskReason}
                            </p>
                          )}
                          {rfi.rejectionReason && (
                            <p className="rounded bg-red-50 p-1.5 text-red-900">
                              <strong>Rejection:</strong> {rfi.rejectionReason}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedSeg.approvalDetails.length > 0 && (
                    <div className="space-y-2">
                      <p className="font-bold uppercase tracking-wider text-slate-500">
                        Approval Records
                      </p>
                      {selectedSeg.approvalDetails.map((a) => (
                        <div key={a.id} className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5">
                          <p className="font-semibold text-emerald-900">
                            {a.status} — Approved by {a.approvedBy}
                          </p>
                          <p className="text-emerald-800">{formatDateTime(a.approvedAt)}</p>
                          {a.revocationReason && (
                            <p className="mt-1 text-orange-800">
                              Revoked by {a.revokedBy}: {a.revocationReason}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedSeg.rejectionDetails.length > 0 && (
                    <div className="space-y-2">
                      <p className="font-bold uppercase tracking-wider text-slate-500">
                        Rejection Records
                      </p>
                      {selectedSeg.rejectionDetails.map((rej) => (
                        <div key={rej.id} className="rounded-lg border border-red-200 bg-red-50/50 p-2.5">
                          <p className="font-semibold text-red-900">{rej.reason}</p>
                          <p className="text-red-700">
                            By {rej.rejectedBy} on {formatDateTime(rej.rejectedAt)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
