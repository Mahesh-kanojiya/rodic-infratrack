"use client";

import React, { useCallback, useEffect, useState } from "react";
import { History, Search, Shield } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RoleBadge } from "@/components/rfi/StatusBadge";
import {
  Card,
  CardContent,
  EmptyState,
  Input,
  LoadingState,
  Select,
} from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [search, setSearch] = useState("");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ limit: "100" });
    if (entityType) params.set("entityType", entityType);
    if (action) params.set("action", action);
    if (search.trim()) params.set("search", search.trim());

    try {
      const res = await fetch(`/api/audit-logs?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message ?? "Access denied");
      }
      setLogs(data.items ?? []);
      setTotal(data.total ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs");
    } finally {
      setLoading(false);
    }
  }, [entityType, action, search]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <AppShell
      title="Immutable Audit Trail"
      subtitle="Tamper-evident chronological log of all RFI transitions, approvals, revocations, plans, and admin actions"
    >
      <div className="space-y-4">
        <Card>
          <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search entity ID, action, or email..."
                className="pl-9"
              />
            </div>

            <Select value={entityType} onChange={(e) => setEntityType(e.target.value)}>
              <option value="">All Entity Types</option>
              <option value="RFI">RFI</option>
              <option value="ApprovalSegment">ApprovalSegment</option>
              <option value="MonthlyProgressPlan">MonthlyProgressPlan</option>
              <option value="Package">Package</option>
              <option value="ConstructionLayer">ConstructionLayer</option>
              <option value="User">User</option>
              <option value="Session">Session</option>
            </Select>

            <Select value={action} onChange={(e) => setAction(e.target.value)}>
              <option value="">All Actions</option>
              <option value="RFI_CREATE_AND_SUBMIT">RFI_CREATE_AND_SUBMIT</option>
              <option value="RFI_SUBMIT">RFI_SUBMIT</option>
              <option value="RFI_SCHEDULE_INSPECTION">RFI_SCHEDULE_INSPECTION</option>
              <option value="RFI_MARK_INSPECTED">RFI_MARK_INSPECTED</option>
              <option value="RFI_APPROVE_FULL">RFI_APPROVE_FULL</option>
              <option value="RFI_PARTIAL_APPROVAL">RFI_PARTIAL_APPROVAL</option>
              <option value="RFI_REJECT_FULL">RFI_REJECT_FULL</option>
              <option value="APPROVAL_REVOKED">APPROVAL_REVOKED</option>
              <option value="MONTHLY_PLAN_CREATE">MONTHLY_PLAN_CREATE</option>
              <option value="MONTHLY_PLAN_UPDATE">MONTHLY_PLAN_UPDATE</option>
            </Select>
          </CardContent>
        </Card>

        {error ? (
          <EmptyState
            icon={<Shield className="h-6 w-6 text-red-500" />}
            title="Authorization Restricted"
            description={error}
          />
        ) : loading ? (
          <LoadingState label="Querying immutable audit ledger..." />
        ) : logs.length === 0 ? (
          <EmptyState
            icon={<History className="h-6 w-6" />}
            title="No audit records found"
            description="Adjust your search or entity filters."
          />
        ) : (
          <Card>
            <div className="border-b border-slate-100 px-5 py-3 text-xs text-slate-500">
              Showing {logs.length} of {total} immutable audit entries
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Entity</th>
                    <th className="px-4 py-3">Old Value</th>
                    <th className="px-4 py-3">New Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <tr key={log.id} className="align-top hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {log.user?.name ?? log.userEmail ?? "System"}
                        </p>
                        <div className="mt-1">
                          <RoleBadge role={log.userRole} />
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-blue-700">
                        {log.action}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800">{log.entityType}</p>
                        <p className="font-mono text-[11px] text-slate-400">{log.entityId}</p>
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        {log.oldValue ? (
                          <pre className="overflow-x-auto rounded bg-slate-50 p-1.5 font-mono text-[10px] text-slate-600">
                            {JSON.stringify(log.oldValue, null, 1)}
                          </pre>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        {log.newValue ? (
                          <pre className="overflow-x-auto rounded bg-emerald-50/60 p-1.5 font-mono text-[10px] text-emerald-900">
                            {JSON.stringify(log.newValue, null, 1)}
                          </pre>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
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
