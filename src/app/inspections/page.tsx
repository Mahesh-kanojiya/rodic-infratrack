"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  GitBranch,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { invalidateClientCache } from "@/lib/client-cache";
import { RFIStatusBadge } from "@/components/rfi/StatusBadge";
import {
  Button,
  Card,
  CardContent,
  EmptyState,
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

interface InspectionRfi {
  id: string;
  rfiNumber: string;
  status: string;
  isAtRisk: boolean;
  version: number;
  startChainage: number;
  endChainage: number;
  submittedAt: string | null;
  scheduledAt: string | null;
  inspectedAt: string | null;
  package: { code: string; name: string };
  layer: { name: string; orderIndex: number };
  company: { name: string };
}

export default function InspectionWorkspacePage() {
  const { toast } = useToast();
  const [rfis, setRfis] = useState<InspectionRfi[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"SUBMITTED" | "SCHEDULED" | "INSPECTED">("SUBMITTED");

  const [activeRfi, setActiveRfi] = useState<InspectionRfi | null>(null);
  const [modalMode, setModalMode] = useState<"schedule" | "inspect" | "approve" | "reject" | null>(null);
  const [scheduleDate, setScheduleDate] = useState(() =>
    new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16)
  );
  const [notes, setNotes] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);

  const loadRfis = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/rfis", { cache: "no-store" });
      const data = await res.json();
      setRfis(data.rfis ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRfis();
  }, [loadRfis]);

  const filtered = rfis.filter((r) => r.status === tab);

  async function executeModalAction() {
    if (!activeRfi || !modalMode) return;
    setBusy(true);
    try {
      let url = "";
      let body: Record<string, unknown> = { expectedVersion: activeRfi.version };
      if (modalMode === "schedule") {
        url = `/api/rfis/${activeRfi.id}/schedule`;
        body.scheduledDate = new Date(scheduleDate).toISOString();
        body.notes = notes;
      } else if (modalMode === "inspect") {
        url = `/api/rfis/${activeRfi.id}/inspect`;
        body.notes = notes;
      } else if (modalMode === "approve") {
        url = `/api/rfis/${activeRfi.id}/approve`;
        body.notes = notes;
      } else if (modalMode === "reject") {
        url = `/api/rfis/${activeRfi.id}/reject`;
        body.reason = rejectReason;
      }

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message ?? "Operation failed");
      }

      invalidateClientCache();
      toast({
        title: `Updated ${activeRfi.rfiNumber}`,
        description: "Inspection state persisted and audited.",
        variant: "success",
      });
      setModalMode(null);
      setActiveRfi(null);
      setNotes("");
      setRejectReason("");
      await loadRfis();
    } catch (err) {
      toast({
        title: "Action Blocked",
        description: err instanceof Error ? err.message : "Failed",
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  const counts = {
    SUBMITTED: rfis.filter((r) => r.status === "SUBMITTED").length,
    SCHEDULED: rfis.filter((r) => r.status === "SCHEDULED").length,
    INSPECTED: rfis.filter((r) => r.status === "INSPECTED").length,
  };

  return (
    <AppShell
      title="Engineer Inspection Workspace"
      subtitle="Schedule field checks, record inspections, and execute concurrency-locked approvals"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap border-b border-slate-300">
          {(["SUBMITTED", "SCHEDULED", "INSPECTED"] as const).map((statusKey) => (
            <button
              key={statusKey}
              onClick={() => setTab(statusKey)}
              className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-[13px] font-semibold transition ${
                tab === statusKey
                  ? "border-blue-700 text-blue-800 bg-white"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>
                {statusKey === "SUBMITTED"
                  ? "Awaiting Schedule"
                  : statusKey === "SCHEDULED"
                    ? "Scheduled Field Visits"
                    : "Ready for Decision"}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                  tab === statusKey
                    ? "bg-blue-50 text-blue-800 border border-blue-200"
                    : "bg-slate-200/70 text-slate-700"
                }`}
              >
                {counts[statusKey]}
              </span>
            </button>
          ))}
        </div>

        {loading ? (
          <LoadingState label="Loading inspection queue..." />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="h-6 w-6" />}
            title={`No RFIs in ${tab.toLowerCase()} queue`}
            description="Select another stage tab or inspect the full RFI Register."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {filtered.map((rfi) => (
              <Card key={rfi.id}>
                <CardContent className="flex flex-col justify-between gap-4 p-5 md:flex-row md:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        href={`/rfis/${rfi.id}`}
                        className="font-mono text-base font-bold text-blue-700 hover:underline"
                      >
                        {rfi.rfiNumber}
                      </Link>
                      <RFIStatusBadge status={rfi.status} isAtRisk={rfi.isAtRisk} />
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                        v{rfi.version}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700">
                      <strong>{rfi.package.code}</strong> • Layer {rfi.layer.orderIndex}:{" "}
                      <strong>{rfi.layer.name}</strong> •{" "}
                      <span className="font-mono">
                        {formatChainageRangeClient(rfi.startChainage, rfi.endChainage)}
                      </span>{" "}
                      ({formatLengthKm(rfi.startChainage, rfi.endChainage)})
                    </p>
                    <p className="text-xs text-slate-500">
                      Contractor: {rfi.company.name} • Submitted: {formatDateTime(rfi.submittedAt)}
                      {rfi.scheduledAt ? ` • Scheduled: ${formatDateTime(rfi.scheduledAt)}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {tab === "SUBMITTED" && (
                      <Button
                        size="sm"
                        onClick={() => {
                          setActiveRfi(rfi);
                          setModalMode("schedule");
                        }}
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        Schedule Inspection
                      </Button>
                    )}

                    {tab === "SCHEDULED" && (
                      <Button
                        size="sm"
                        onClick={() => {
                          setActiveRfi(rfi);
                          setModalMode("inspect");
                        }}
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        Mark Inspected
                      </Button>
                    )}

                    {tab === "INSPECTED" && (
                      <>
                        <Button
                          variant="success"
                          size="sm"
                          onClick={() => {
                            setActiveRfi(rfi);
                            setModalMode("approve");
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve Full
                        </Button>
                        <Link href={`/rfis/${rfi.id}/partial-approval`}>
                          <Button variant="primary" size="sm">
                            <GitBranch className="h-3.5 w-3.5" />
                            Partial Approve
                          </Button>
                        </Link>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setActiveRfi(rfi);
                            setModalMode("reject");
                          }}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </>
                    )}

                    <Link href={`/rfis/${rfi.id}`}>
                      <Button variant="outline" size="sm">
                        Details
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(activeRfi && modalMode)}
        onClose={() => setModalMode(null)}
        title={
          modalMode === "schedule"
            ? `Schedule Inspection — ${activeRfi?.rfiNumber}`
            : modalMode === "inspect"
              ? `Mark Inspected — ${activeRfi?.rfiNumber}`
              : modalMode === "approve"
                ? `Approve Full Stretch — ${activeRfi?.rfiNumber}`
                : `Reject Stretch — ${activeRfi?.rfiNumber}`
        }
      >
        <div className="space-y-4">
          {modalMode === "schedule" && (
            <div>
              <Label>Scheduled Inspection Time</Label>
              <Input
                type="datetime-local"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
              />
            </div>
          )}

          {modalMode === "reject" ? (
            <div>
              <Label>Mandatory Rejection Reason</Label>
              <Textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="State field test failure or workmanship defect..."
              />
            </div>
          ) : (
            <div>
              <Label>Inspection / Decision Notes</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional field notes..."
              />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalMode(null)}>
              Cancel
            </Button>
            <Button
              variant={
                modalMode === "approve"
                  ? "success"
                  : modalMode === "reject"
                    ? "danger"
                    : "primary"
              }
              loading={busy}
              onClick={executeModalAction}
            >
              Confirm
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
