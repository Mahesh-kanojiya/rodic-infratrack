"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { FilePlus2, FileText, Search } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthContext";
import { RFIStatusBadge } from "@/components/rfi/StatusBadge";
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  LoadingState,
  Select,
} from "@/components/ui/primitives";
import {
  formatChainageRangeClient,
  formatLengthKm,
} from "@/lib/chainage-client";
import { formatDateTime } from "@/lib/utils";

interface RFIListItem {
  id: string;
  rfiNumber: string;
  revisionNumber: number;
  startChainage: number;
  endChainage: number;
  status: string;
  isAtRisk: boolean;
  workLocation: string | null;
  submittedAt: string | null;
  createdAt: string;
  package: { id: string; code: string; name: string };
  layer: { id: string; code: string; name: string; orderIndex: number };
  company: { id: string; name: string };
  assignedEngineer: { id: string; name: string } | null;
  approvalSegments: Array<{ id: string; status: string; startChainage: number; endChainage: number }>;
}

export default function RFIListPage() {
  const { user } = useAuth();
  const [rfis, setRfis] = useState<RFIListItem[]>([]);
  const [packages, setPackages] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [layers, setLayers] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [packageId, setPackageId] = useState("");
  const [layerId, setLayerId] = useState("");
  const [status, setStatus] = useState("");
  const [atRiskOnly, setAtRiskOnly] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/packages").then((r) => r.json()),
      fetch("/api/layers").then((r) => r.json()),
    ]).then(([pkgRes, layerRes]) => {
      setPackages(pkgRes.packages ?? []);
      setLayers(layerRes.layers ?? []);
    });
  }, []);

  const loadRfis = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (packageId) params.set("packageId", packageId);
    if (layerId) params.set("layerId", layerId);
    if (status) params.set("status", status);
    if (atRiskOnly) params.set("atRisk", "true");
    if (search.trim()) params.set("search", search.trim());

    try {
      const res = await fetch(`/api/rfis?${params.toString()}`, { cache: "no-store" });
      const data = await res.json();
      setRfis(data.rfis ?? []);
    } finally {
      setLoading(false);
    }
  }, [packageId, layerId, status, atRiskOnly, search]);

  useEffect(() => {
    loadRfis();
  }, [loadRfis]);

  return (
    <AppShell
      title="RFI Register"
      subtitle="Search and inspect all Request for Inspection records across assigned road packages"
      actions={
        (user?.role === "CONTRACTOR" || user?.role === "ADMIN") && (
          <Link href="/rfis/new">
            <Button size="sm">
              <FilePlus2 className="h-4 w-4" />
              Create RFI
            </Button>
          </Link>
        )
      }
    >
      <div className="space-y-4">
        <Card>
          <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search RFI number..."
                className="pl-9"
              />
            </div>

            <Select value={packageId} onChange={(e) => setPackageId(e.target.value)}>
              <option value="">All Packages</option>
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </Select>

            <Select value={layerId} onChange={(e) => setLayerId(e.target.value)}>
              <option value="">All Layers</option>
              {layers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>

            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="INSPECTED">Inspected</option>
              <option value="APPROVED">Approved</option>
              <option value="PARTLY_APPROVED">Partly Approved</option>
              <option value="REJECTED">Rejected</option>
            </Select>

            <label className="flex cursor-pointer items-center gap-2 rounded border border-slate-300 bg-white px-2.5 text-[13px] text-slate-700">
              <input
                type="checkbox"
                checked={atRiskOnly}
                onChange={(e) => setAtRiskOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-orange-600"
              />
              <span>At Risk Only</span>
            </label>
          </CardContent>
        </Card>

        {loading ? (
          <LoadingState label="Loading RFIs..." />
        ) : rfis.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="No RFIs match the selected filters"
            description="Try clearing your search or status filters, or submit a new RFI."
          />
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-100/80 font-mono text-[10.5px] uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">RFI Number</th>
                    <th className="px-4 py-2.5">Package</th>
                    <th className="px-4 py-2.5">Layer</th>
                    <th className="px-4 py-2.5">Chainage Range</th>
                    <th className="px-4 py-2.5">Length</th>
                    <th className="px-4 py-2.5">Contractor</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Submitted</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rfis.map((rfi) => (
                    <tr key={rfi.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-blue-700">
                        <Link href={`/rfis/${rfi.id}`} className="hover:underline">
                          {rfi.rfiNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{rfi.package.code}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {rfi.layer.orderIndex}. {rfi.layer.name}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-800">
                        {formatChainageRangeClient(rfi.startChainage, rfi.endChainage)}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-600">
                        {formatLengthKm(rfi.startChainage, rfi.endChainage)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{rfi.company.name}</td>
                      <td className="px-4 py-3">
                        <RFIStatusBadge status={rfi.status} isAtRisk={rfi.isAtRisk} />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(rfi.submittedAt ?? rfi.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link href={`/rfis/${rfi.id}`}>
                          <Button variant="outline" size="sm">
                            Open
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
