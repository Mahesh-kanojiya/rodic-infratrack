"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  GitBranch,
  History,
  RotateCcw,
  Send,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthContext";
import { invalidateClientCache } from "@/lib/client-cache";
import { RFIStatusBadge } from "@/components/rfi/StatusBadge";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  LoadingState,
  Modal,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import {
  formatChainageRangeClient,
  formatLengthKm,
} from "@/lib/chainage-client";
import { formatDateTime } from "@/lib/utils";

interface RFIDetailData {
  id: string;
  rfiNumber: string;
  revisionNumber: number;
  startChainage: number;
  endChainage: number;
  workLocation: string | null;
  description: string | null;
  status: string;
  isAtRisk: boolean;
  atRiskReason: string | null;
  rejectionReason: string | null;
  version: number;
  activeApprovedMetres: number;
  submittedAt: string | null;
  scheduledAt: string | null;
  inspectedAt: string | null;
  decidedAt: string | null;
  createdAt: string;
  package: { id: string; code: string; name: string };
  layer: { id: string; code: string; name: string; orderIndex: number };
  company: { id: string; name: string };
  createdBy: { name: string; email: string };
  assignedEngineer: { name: string; email: string } | null;
  parentRfi: { id: string; rfiNumber: string; status: string } | null;
  revisionFamily: Array<{
    id: string;
    rfiNumber: string;
    revisionNumber: number;
    status: string;
    startChainage: number;
    endChainage: number;
    isAtRisk: boolean;
  }>;
  statusHistory: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    comment: string | null;
    createdAt: string;
    changedBy: { name: string; role: string };
  }>;
  inspections: Array<{
    id: string;
    scheduledDate: string;
    inspectedAt: string | null;
    outcome: string;
    notes: string | null;
    inspector: { name: string };
  }>;
  approvalSegments: Array<{
    id: string;
    startChainage: number;
    endChainage: number;
    status: "ACTIVE" | "REVOKED";
    approvedAt: string;
    approvedBy: { name: string };
    revokedAt: string | null;
    revokedBy: { name: string } | null;
    revocationReason: string | null;
  }>;
  rejectionSegments: Array<{
    id: string;
    startChainage: number;
    endChainage: number;
    reason: string;
    rejectedAt: string;
    rejectedBy: { name: string };
  }>;
}

export default function RFIDetailPage() {
  const params = useParams<{ id: string }>();
  const rfiId = params.id;
  const { user } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const [rfi, setRfi] = useState<RFIDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Modals
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(() =>
    new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16)
  );
  const [scheduleNotes, setScheduleNotes] = useState("");

  const [inspectOpen, setInspectOpen] = useState(false);
  const [inspectNotes, setInspectNotes] = useState("");

  const [approveOpen, setApproveOpen] = useState(false);
  const [approveNotes, setApproveNotes] = useState("");

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const [revokeSegmentId, setRevokeSegmentId] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState("");

  const fetchDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/rfis/${rfiId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message ?? "Failed to load RFI");
      }
      setRfi(data.rfi);
      setActionError(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to load RFI");
    } finally {
      setLoading(false);
    }
  }, [rfiId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  async function runAction(url: string, body?: object, successMsg?: string) {
    setBusy(true);
    setActionError(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error?.message ?? "Action failed";
        setActionError(msg);
        toast({ title: "Action Blocked", description: msg, variant: "error" });
        return null;
      }
      invalidateClientCache();
      toast({
        title: successMsg ?? "Updated",
        description: "Database state and audit trail updated.",
        variant: "success",
      });
      await fetchDetail();
      return data;
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke() {
    if (!revokeSegmentId) return;
    const data = await runAction(
      `/api/approvals/${revokeSegmentId}/revoke`,
      { reason: revokeReason },
      "Approval Revoked (Variant B)"
    );
    if (data) {
      setRevokeSegmentId(null);
      setRevokeReason("");
    }
  }

  async function handleRevise() {
    const data = await runAction(
      `/api/rfis/${rfiId}/revise`,
      { submitImmediately: true },
      "Revision Created & Submitted"
    );
    if (data?.rfi?.id) {
      router.push(`/rfis/${data.rfi.id}`);
    }
  }

  const isEngineerOrAdmin = user?.role === "ENGINEER" || user?.role === "ADMIN";
  const isContractorOrAdmin = user?.role === "CONTRACTOR" || user?.role === "ADMIN";

  return (
    <AppShell
      title={rfi ? `RFI ${rfi.rfiNumber}` : "RFI Details"}
      subtitle={
        rfi
          ? `${rfi.package.code} • Layer ${rfi.layer.orderIndex}: ${rfi.layer.name} • Version v${rfi.version}`
          : "Loading inspection dossier"
      }
      actions={
        <Link href="/rfis">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Register
          </Button>
        </Link>
      }
    >
      {loading ? (
        <LoadingState label="Loading RFI details and history..." />
      ) : !rfi ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-red-600">
            {actionError ?? "RFI not found."}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {actionError && (
            <div className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <p className="font-bold">Operation Error / Conflict</p>
                <p className="mt-0.5 text-xs">{actionError}</p>
              </div>
            </div>
          )}

          {rfi.isAtRisk && (
            <div className="flex items-start gap-3 rounded-xl border border-orange-300 bg-orange-50 p-4 text-orange-950">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" />
              <div>
                <p className="text-sm font-bold">AT RISK — Underlying Layer Approval Revoked (Variant B)</p>
                <p className="mt-0.5 text-xs text-orange-900">{rfi.atRiskReason}</p>
              </div>
            </div>
          )}

          {/* Header & Role Actions */}
          <Card>
            <CardContent className="flex flex-col justify-between gap-4 p-5 md:flex-row md:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-xl font-bold text-slate-900">
                    {rfi.rfiNumber}
                  </span>
                  <RFIStatusBadge status={rfi.status} isAtRisk={rfi.isAtRisk} />
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                    Lock Version: v{rfi.version}
                  </span>
                </div>
                <p className="text-sm text-slate-600">
                  <strong>{rfi.package.code}</strong> ({rfi.package.name}) • Layer{" "}
                  <strong>{rfi.layer.name}</strong> • Chainage{" "}
                  <strong className="font-mono text-slate-900">
                    {formatChainageRangeClient(rfi.startChainage, rfi.endChainage)}
                  </strong>{" "}
                  ({formatLengthKm(rfi.startChainage, rfi.endChainage)})
                </p>
                <p className="text-xs text-slate-500">
                  Contractor: {rfi.company.name} • Submitted by {rfi.createdBy.name}
                  {rfi.assignedEngineer ? ` • Engineer: ${rfi.assignedEngineer.name}` : ""}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {isContractorOrAdmin && rfi.status === "DRAFT" && (
                  <Button
                    loading={busy}
                    onClick={() => runAction(`/api/rfis/${rfi.id}/submit`, {}, "RFI Submitted")}
                  >
                    <Send className="h-4 w-4" />
                    Submit RFI
                  </Button>
                )}

                {isContractorOrAdmin &&
                  (rfi.status === "REJECTED" || rfi.status === "PARTLY_APPROVED") && (
                    <Button loading={busy} onClick={handleRevise}>
                      <GitBranch className="h-4 w-4" />
                      Resubmit as Revision
                    </Button>
                  )}

                {isEngineerOrAdmin && rfi.status === "SUBMITTED" && (
                  <Button loading={busy} onClick={() => setScheduleOpen(true)}>
                    <Calendar className="h-4 w-4" />
                    Schedule Inspection
                  </Button>
                )}

                {isEngineerOrAdmin && rfi.status === "SCHEDULED" && (
                  <Button loading={busy} onClick={() => setInspectOpen(true)}>
                    <ClipboardCheck className="h-4 w-4" />
                    Mark Inspected
                  </Button>
                )}

                {isEngineerOrAdmin && rfi.status === "INSPECTED" && (
                  <>
                    <Button
                      variant="success"
                      loading={busy}
                      onClick={() => setApproveOpen(true)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve Full
                    </Button>
                    <Link href={`/rfis/${rfi.id}/partial-approval`}>
                      <Button variant="primary">
                        <GitBranch className="h-4 w-4" />
                        Partial Approval
                      </Button>
                    </Link>
                    <Button
                      variant="danger"
                      loading={busy}
                      onClick={() => setRejectOpen(true)}
                    >
                      <XCircle className="h-4 w-4" />
                      Reject Full
                    </Button>
                  </>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left: Segments & Description */}
            <div className="space-y-6 lg:col-span-7">
              <Card>
                <CardHeader>
                  <CardTitle>Work Scope & Timeline</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
                    <div>
                      <span className="text-slate-500">Work Location:</span>
                      <p className="font-semibold text-slate-900">{rfi.workLocation ?? "—"}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Active Approved Length:</span>
                      <p className="font-semibold text-emerald-700">
                        {(rfi.activeApprovedMetres / 1000).toFixed(3)} km ({rfi.activeApprovedMetres} m)
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Submitted At:</span>
                      <p className="font-medium text-slate-800">{formatDateTime(rfi.submittedAt)}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Inspected At:</span>
                      <p className="font-medium text-slate-800">{formatDateTime(rfi.inspectedAt)}</p>
                    </div>
                  </div>
                  <p className="text-slate-700">{rfi.description || "No additional notes provided."}</p>
                  {rfi.rejectionReason && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                      <strong>Rejection Reason:</strong> {rfi.rejectionReason}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Approval & Rejection Segments */}
              <Card>
                <CardHeader>
                  <CardTitle>Approval & Rejection Segments</CardTitle>
                  <CardDescription>
                    Historical records are preserved permanently; engineers may revoke active approvals (Variant B)
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {rfi.approvalSegments.length === 0 && rfi.rejectionSegments.length === 0 ? (
                    <p className="text-xs text-slate-500">No approval or rejection decisions recorded yet.</p>
                  ) : (
                    <>
                      {rfi.approvalSegments.map((seg) => (
                        <div
                          key={seg.id}
                          className={`flex flex-col justify-between gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-center ${
                            seg.status === "ACTIVE"
                              ? "border-emerald-200 bg-emerald-50/70"
                              : "border-orange-200 bg-orange-50/70"
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-slate-900">
                                {formatChainageRangeClient(seg.startChainage, seg.endChainage)}
                              </span>
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  seg.status === "ACTIVE"
                                    ? "bg-emerald-600 text-white"
                                    : "bg-orange-600 text-white"
                                }`}
                              >
                                {seg.status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">
                              Approved by {seg.approvedBy.name} on {formatDateTime(seg.approvedAt)}
                            </p>
                            {seg.status === "REVOKED" && (
                              <p className="text-xs font-medium text-orange-900">
                                Revoked by {seg.revokedBy?.name}: {seg.revocationReason}
                              </p>
                            )}
                          </div>
                          {isEngineerOrAdmin && seg.status === "ACTIVE" && (
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setRevokeSegmentId(seg.id)}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Revoke Approval
                            </Button>
                          )}
                        </div>
                      ))}

                      {rfi.rejectionSegments.map((rej) => (
                        <div
                          key={rej.id}
                          className="rounded-lg border border-red-200 bg-red-50/70 p-3.5"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-red-950">
                              {formatChainageRangeClient(rej.startChainage, rej.endChainage)}
                            </span>
                            <span className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                              REJECTED
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-medium text-red-900">Reason: {rej.reason}</p>
                          <p className="mt-0.5 text-[11px] text-red-700">
                            By {rej.rejectedBy.name} on {formatDateTime(rej.rejectedAt)}
                          </p>
                        </div>
                      ))}
                    </>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Right: Revision Lineage & Status History */}
            <div className="space-y-6 lg:col-span-5">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-blue-600" />
                    Revision Lineage
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {rfi.revisionFamily.map((item) => (
                    <Link
                      key={item.id}
                      href={`/rfis/${item.id}`}
                      className={`flex items-center justify-between rounded-lg border p-2.5 text-xs transition ${
                        item.id === rfi.id
                          ? "border-blue-400 bg-blue-50/60"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div>
                        <p className="font-mono font-bold text-slate-900">{item.rfiNumber}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {formatChainageRangeClient(item.startChainage, item.endChainage)}
                        </p>
                      </div>
                      <RFIStatusBadge status={item.status} isAtRisk={item.isAtRisk} />
                    </Link>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <History className="h-4 w-4 text-slate-600" />
                    Complete State & Inspection History
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {rfi.statusHistory.map((h) => (
                    <div key={h.id} className="border-l-2 border-blue-200 pl-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">
                          {h.fromStatus ? `${h.fromStatus} → ${h.toStatus}` : h.toStatus}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatDateTime(h.createdAt)}
                        </span>
                      </div>
                      {h.comment && <p className="mt-0.5 text-slate-600">{h.comment}</p>}
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        By {h.changedBy.name} ({h.changedBy.role})
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Modals */}
          <Modal
            open={scheduleOpen}
            onClose={() => setScheduleOpen(false)}
            title={`Schedule Inspection — ${rfi.rfiNumber}`}
          >
            <div className="space-y-4">
              <div>
                <Label>Inspection Date & Time</Label>
                <Input
                  type="datetime-local"
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                />
              </div>
              <div>
                <Label>Scheduling Notes</Label>
                <Textarea
                  value={scheduleNotes}
                  onChange={(e) => setScheduleNotes(e.target.value)}
                  placeholder="Testing equipment or witness requirements..."
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setScheduleOpen(false)}>
                  Cancel
                </Button>
                <Button
                  loading={busy}
                  onClick={async () => {
                    const res = await runAction(
                      `/api/rfis/${rfi.id}/schedule`,
                      {
                        scheduledDate: new Date(scheduleDate).toISOString(),
                        notes: scheduleNotes,
                        expectedVersion: rfi.version,
                      },
                      "Inspection Scheduled"
                    );
                    if (res) setScheduleOpen(false);
                  }}
                >
                  Confirm Schedule
                </Button>
              </div>
            </div>
          </Modal>

          <Modal
            open={inspectOpen}
            onClose={() => setInspectOpen(false)}
            title={`Record Field Inspection — ${rfi.rfiNumber}`}
          >
            <div className="space-y-4">
              <div>
                <Label>Field Inspection Observations</Label>
                <Textarea
                  value={inspectNotes}
                  onChange={(e) => setInspectNotes(e.target.value)}
                  placeholder="Record compaction, camber, level checks, and lab test observations..."
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setInspectOpen(false)}>
                  Cancel
                </Button>
                <Button
                  loading={busy}
                  onClick={async () => {
                    const res = await runAction(
                      `/api/rfis/${rfi.id}/inspect`,
                      { notes: inspectNotes, expectedVersion: rfi.version },
                      "Inspection Recorded"
                    );
                    if (res) setInspectOpen(false);
                  }}
                >
                  Mark Inspected
                </Button>
              </div>
            </div>
          </Modal>

          <Modal
            open={approveOpen}
            onClose={() => setApproveOpen(false)}
            title={`Full Approval — ${rfi.rfiNumber}`}
            description={`Approve full range ${formatChainageRangeClient(rfi.startChainage, rfi.endChainage)} (Lock Version v${rfi.version}). Protected by PostgreSQL FOR UPDATE concurrency lock.`}
          >
            <div className="space-y-4">
              <div>
                <Label>Approval Remarks</Label>
                <Textarea
                  value={approveNotes}
                  onChange={(e) => setApproveNotes(e.target.value)}
                  placeholder="Optional sign-off comments..."
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setApproveOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="success"
                  loading={busy}
                  onClick={async () => {
                    const res = await runAction(
                      `/api/rfis/${rfi.id}/approve`,
                      { notes: approveNotes, expectedVersion: rfi.version },
                      "RFI Fully Approved"
                    );
                    if (res) setApproveOpen(false);
                  }}
                >
                  Approve Full Stretch
                </Button>
              </div>
            </div>
          </Modal>

          <Modal
            open={rejectOpen}
            onClose={() => setRejectOpen(false)}
            title={`Reject RFI — ${rfi.rfiNumber}`}
          >
            <div className="space-y-4">
              <div>
                <Label>Mandatory Rejection Reason</Label>
                <Textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Specify failed field density, moisture content, or surface defect..."
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setRejectOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  loading={busy}
                  onClick={async () => {
                    const res = await runAction(
                      `/api/rfis/${rfi.id}/reject`,
                      { reason: rejectReason, expectedVersion: rfi.version },
                      "RFI Rejected"
                    );
                    if (res) setRejectOpen(false);
                  }}
                >
                  Confirm Rejection
                </Button>
              </div>
            </div>
          </Modal>

          <Modal
            open={Boolean(revokeSegmentId)}
            onClose={() => setRevokeSegmentId(null)}
            title="Revoke Approved Stretch (Variant B)"
            description="Revoking this segment preserves history, excludes the stretch from valid progress, and flags intersecting upper-layer RFIs as AT RISK."
          >
            <div className="space-y-4">
              <div>
                <Label>Mandatory Revocation Reason (e.g. Lab Failure)</Label>
                <Textarea
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="e.g. 28-day lab CBR / gradation test failed..."
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setRevokeSegmentId(null)}>
                  Cancel
                </Button>
                <Button variant="danger" loading={busy} onClick={handleRevoke}>
                  Revoke Approval
                </Button>
              </div>
            </div>
          </Modal>
        </div>
      )}
    </AppShell>
  );
}
