"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarRange, Save, Upload } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthContext";
import { getCached, invalidateClientCache, setCached } from "@/lib/client-cache";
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
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/utils";

export default function MonthlyPlanningPage() {
  const { toast } = useToast();
  const { packages, layers, metadataLoaded } = useAuth();
  const [packageId, setPackageId] = useState("");
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [layerId, setLayerId] = useState("");
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [plannedKm, setPlannedKm] = useState("2.5");
  const [csvText, setCsvText] = useState("GSB,2026-12,3.0\nWMM,2026-12,2.5");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!packageId && packages.length > 0) setPackageId(packages[0].id);
    if (!layerId && layers.length > 0) setLayerId(layers[0].id);
    if (metadataLoaded && packages.length === 0) setLoading(false);
  }, [packages, layers, metadataLoaded, packageId, layerId]);

  const loadPlans = useCallback(async () => {
    if (!packageId) return;
    const cached = getCached<any[]>(`plans:${packageId}`);
    if (cached) {
      setPlans(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch(`/api/planning?packageId=${packageId}`, { cache: "no-store" });
      const data = await res.json();
      const list = data.plans ?? [];
      setCached(`plans:${packageId}`, list);
      setPlans(list);
    } finally {
      setLoading(false);
    }
  }, [packageId]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  async function saveSingleEntry(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/planning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entries: [
            {
              packageId,
              layerId,
              month,
              plannedKm: Number(plannedKm),
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message ?? "Failed to save plan");
      invalidateClientCache();
      toast({
        title: "Monthly Plan Saved",
        description: `Target updated for ${month}.`,
        variant: "success",
      });
      await loadPlans();
    } catch (err) {
      toast({
        title: "Plan Error",
        description: err instanceof Error ? err.message : "Failed",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleBulkCsvUpload() {
    setSaving(true);
    try {
      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const entries = lines.map((line) => {
        const [layerCodeOrName, m, km] = line.split(",").map((s) => s.trim());
        const matchedLayer = layers.find(
          (l) =>
            l.code.toUpperCase() === layerCodeOrName.toUpperCase() ||
            l.name.toUpperCase() === layerCodeOrName.toUpperCase()
        );
        if (!matchedLayer) {
          throw new Error(`Unknown construction layer "${layerCodeOrName}" in CSV.`);
        }
        return {
          packageId,
          layerId: matchedLayer.id,
          month: m,
          plannedKm: Number(km),
        };
      });

      const res = await fetch("/api/planning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message ?? "Bulk upload failed");

      toast({
        title: `Uploaded ${entries.length} Monthly Targets`,
        description: "Baseline schedule updated in database.",
        variant: "success",
      });
      await loadPlans();
    } catch (err) {
      toast({
        title: "Bulk Upload Failed",
        description: err instanceof Error ? err.message : "Invalid CSV format",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="Monthly Progress Planning"
      subtitle="Configure monthly planned kilometres per package and construction layer"
    >
      <div className="space-y-6">
        <Card>
          <CardContent className="p-4">
            <Label>Active Road Package</Label>
            <div className="max-w-md">
              <Select value={packageId} onChange={(e) => setPackageId(e.target.value)}>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </Select>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarRange className="h-4 w-4 text-blue-600" />
                Enter Single Monthly Target
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveSingleEntry} className="space-y-4">
                <div>
                  <Label>Construction Layer</Label>
                  <Select value={layerId} onChange={(e) => setLayerId(e.target.value)}>
                    {layers.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.orderIndex}. {l.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Month (YYYY-MM)</Label>
                    <Input
                      type="month"
                      value={month}
                      onChange={(e) => setMonth(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label>Planned Kilometres</Label>
                    <Input
                      type="number"
                      step="0.001"
                      min="0"
                      value={plannedKm}
                      onChange={(e) => setPlannedKm(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <Button type="submit" loading={saving}>
                  <Save className="h-4 w-4" />
                  Save Monthly Target
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Upload className="h-4 w-4 text-blue-600" />
                Bulk CSV Schedule Upload
              </CardTitle>
              <CardDescription>
                Format: <code className="font-mono">LAYER_CODE,YYYY-MM,PLANNED_KM</code> (one per line)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea
                rows={4}
                className="font-mono text-xs"
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
              />
              <Button variant="outline" loading={saving} onClick={handleBulkCsvUpload}>
                <Upload className="h-4 w-4" />
                Import CSV Entries
              </Button>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Stored Monthly Baseline Plans</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <LoadingState label="Loading monthly plans..." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Month</th>
                      <th className="px-5 py-3">Layer</th>
                      <th className="px-5 py-3">Planned (km)</th>
                      <th className="px-5 py-3">Created / Updated By</th>
                      <th className="px-5 py-3">Created Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {plans.map((p) => (
                      <tr key={p.id}>
                        <td className="px-5 py-3 font-mono font-semibold text-slate-900">{p.month}</td>
                        <td className="px-5 py-3 text-slate-700">
                          {p.layer.orderIndex}. {p.layer.name}
                        </td>
                        <td className="px-5 py-3 font-mono font-bold text-blue-700">
                          {Number(p.plannedKm).toFixed(3)} km
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600">{p.createdBy.name}</td>
                        <td className="px-5 py-3 text-xs text-slate-500">
                          {formatDateTime(p.createdAt)}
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
    </AppShell>
  );
}
