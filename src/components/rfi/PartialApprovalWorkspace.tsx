"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  GitBranch,
  Plus,
  Trash2,
} from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { invalidateClientCache } from "@/lib/client-cache";
import {
  formatChainageClient,
  formatChainageRangeClient,
  parseChainageClient,
} from "@/lib/chainage-client";

interface PartialRfiTarget {
  id: string;
  rfiNumber: string;
  status: string;
  version: number;
  startChainage: number;
  endChainage: number;
  package: { code: string; name: string };
  layer: { name: string; orderIndex: number };
}

interface ApprovedInputRow {
  start: string;
  end: string;
}

interface RejectedInputRow {
  start: string;
  end: string;
  reason: string;
}

export function PartialApprovalWorkspace({ rfi }: { rfi: PartialRfiTarget }) {
  const router = useRouter();
  const { toast } = useToast();

  const midPoint = Math.round((rfi.startChainage + rfi.endChainage) / 2);
  // Default example split (for 10+000 to 10+500 -> 10+000..10+300 and 10+300..10+500)
  const defaultSplit =
    rfi.endChainage - rfi.startChainage === 500
      ? rfi.startChainage + 300
      : midPoint;

  const [approvedRows, setApprovedRows] = useState<ApprovedInputRow[]>([
    {
      start: formatChainageClient(rfi.startChainage),
      end: formatChainageClient(defaultSplit),
    },
  ]);
  const [rejectedRows, setRejectedRows] = useState<RejectedInputRow[]>([
    {
      start: formatChainageClient(defaultSplit),
      end: formatChainageClient(rfi.endChainage),
      reason: "Compaction & surface tolerance below specification",
    },
  ]);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const split =
      rfi.endChainage - rfi.startChainage === 500
        ? rfi.startChainage + 300
        : Math.round((rfi.startChainage + rfi.endChainage) / 2);
    setApprovedRows([
      {
        start: formatChainageClient(rfi.startChainage),
        end: formatChainageClient(split),
      },
    ]);
    setRejectedRows([
      {
        start: formatChainageClient(split),
        end: formatChainageClient(rfi.endChainage),
        reason: "Compaction & surface tolerance below specification",
      },
    ]);
    setError(null);
  }, [rfi]);

  const totalSpan = Math.max(1, rfi.endChainage - rfi.startChainage);

  const previewSegments = [
    ...approvedRows.map((a) => ({
      kind: "APPROVED" as const,
      s: parseChainageClient(a.start),
      e: parseChainageClient(a.end),
    })),
    ...rejectedRows.map((r) => ({
      kind: "REJECTED" as const,
      s: parseChainageClient(r.start),
      e: parseChainageClient(r.end),
    })),
  ].filter((x) => x.s !== null && x.e !== null && x.s < x.e) as Array<{
    kind: "APPROVED" | "REJECTED";
    s: number;
    e: number;
  }>;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch(`/api/rfis/${rfi.id}/partial-approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approvedSegments: approvedRows.map((a) => ({
            startChainage: a.start,
            endChainage: a.end,
          })),
          rejectedSegments: rejectedRows.map((r) => ({
            startChainage: r.start,
            endChainage: r.end,
            reason: r.reason,
          })),
          notes,
          expectedVersion: rfi.version,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error?.message ?? "Partial approval failed";
        setError(msg);
        toast({ title: "Partial Approval Blocked", description: msg, variant: "error" });
        return;
      }

      invalidateClientCache();
      toast({
        title: `Partial Approval Recorded — ${rfi.rfiNumber}`,
        description: `Created revision ${data.createdRevisions.map((x: { rfiNumber: string }) => x.rfiNumber).join(", ")} for rejected portion.`,
        variant: "success",
      });
      router.push(`/rfis/${rfi.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div>
            <p className="font-bold">Validation / Concurrency Error</p>
            <p className="mt-0.5 text-xs">{error}</p>
          </div>
        </div>
      )}

      {/* Visual Chainage Partition Bar */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>
              Partition Preview — {rfi.rfiNumber} ({rfi.package.code} / {rfi.layer.name})
            </span>
            <span className="font-mono text-sm text-slate-600">
              Parent Range: {formatChainageRangeClient(rfi.startChainage, rfi.endChainage)}
            </span>
          </CardTitle>
          <CardDescription>
            Approved and rejected segments must stay inside the parent RFI, not overlap, and cover the full inspected span.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative h-10 w-full overflow-hidden rounded-lg border border-slate-300 bg-slate-100">
            {previewSegments.map((seg, idx) => {
              const clampedStart = Math.max(rfi.startChainage, seg.s);
              const clampedEnd = Math.min(rfi.endChainage, seg.e);
              if (clampedStart >= clampedEnd) return null;
              const leftPct = ((clampedStart - rfi.startChainage) / totalSpan) * 100;
              const widthPct = ((clampedEnd - clampedStart) / totalSpan) * 100;
              return (
                <div
                  key={idx}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  className={`absolute top-0 flex h-full items-center justify-center border-r border-white/50 text-[11px] font-bold text-white ${
                    seg.kind === "APPROVED" ? "bg-emerald-600" : "bg-red-600"
                  }`}
                >
                  {formatChainageRangeClient(seg.s, seg.e)}
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex justify-between font-mono text-[11px] text-slate-500">
            <span>{formatChainageClient(rfi.startChainage)}</span>
            <span>{formatChainageClient(rfi.endChainage)}</span>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Approved Segments */}
        <Card className="border-emerald-200">
          <CardHeader className="flex flex-row items-center justify-between bg-emerald-50/50">
            <div>
              <CardTitle className="flex items-center gap-2 text-emerald-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Approved Segments
              </CardTitle>
              <CardDescription>Counted immediately toward actual progress</CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setApprovedRows((prev) => [
                  ...prev,
                  {
                    start: formatChainageClient(rfi.startChainage),
                    end: formatChainageClient(rfi.endChainage),
                  },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {approvedRows.map((row, idx) => (
              <div key={idx} className="flex items-end gap-2 rounded-lg border border-emerald-100 bg-emerald-50/30 p-3">
                <div className="flex-1">
                  <Label>Start Chainage</Label>
                  <Input
                    value={row.start}
                    onChange={(e) => {
                      const copy = [...approvedRows];
                      copy[idx].start = e.target.value;
                      setApprovedRows(copy);
                    }}
                    className="font-mono"
                  />
                </div>
                <div className="flex-1">
                  <Label>End Chainage</Label>
                  <Input
                    value={row.end}
                    onChange={(e) => {
                      const copy = [...approvedRows];
                      copy[idx].end = e.target.value;
                      setApprovedRows(copy);
                    }}
                    className="font-mono"
                  />
                </div>
                {approvedRows.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setApprovedRows((prev) => prev.filter((_, i) => i !== idx))
                    }
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Rejected Segments */}
        <Card className="border-red-200">
          <CardHeader className="flex flex-row items-center justify-between bg-red-50/50">
            <div>
              <CardTitle className="flex items-center gap-2 text-red-900">
                <GitBranch className="h-4 w-4 text-red-600" />
                Rejected Segments (Auto-Creates Revision)
              </CardTitle>
              <CardDescription>Excluded from progress; generates /R1 draft for contractor</CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setRejectedRows((prev) => [
                  ...prev,
                  {
                    start: formatChainageClient(rfi.startChainage),
                    end: formatChainageClient(rfi.endChainage),
                    reason: "",
                  },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {rejectedRows.map((row, idx) => (
              <div key={idx} className="space-y-2 rounded-lg border border-red-100 bg-red-50/30 p-3">
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Label>Start Chainage</Label>
                    <Input
                      value={row.start}
                      onChange={(e) => {
                        const copy = [...rejectedRows];
                        copy[idx].start = e.target.value;
                        setRejectedRows(copy);
                      }}
                      className="font-mono"
                    />
                  </div>
                  <div className="flex-1">
                    <Label>End Chainage</Label>
                    <Input
                      value={row.end}
                      onChange={(e) => {
                        const copy = [...rejectedRows];
                        copy[idx].end = e.target.value;
                        setRejectedRows(copy);
                      }}
                      className="font-mono"
                    />
                  </div>
                  {rejectedRows.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setRejectedRows((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  )}
                </div>
                <div>
                  <Label>Rejection Reason</Label>
                  <Input
                    required
                    value={row.reason}
                    onChange={(e) => {
                      const copy = [...rejectedRows];
                      copy[idx].reason = e.target.value;
                      setRejectedRows(copy);
                    }}
                    placeholder="Mandatory reason for rejecting this chainage stretch..."
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <Label>Inspection Summary Notes</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional summary notes for the atomic partial approval transaction..."
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => router.back()}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Commit Partial Approval & Create Revision
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
