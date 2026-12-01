"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Info, Save, Send } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import {
  formatChainageClient,
  parseChainageClient,
} from "@/lib/chainage-client";

interface PackageOption {
  id: string;
  code: string;
  name: string;
  startChainage: number;
  endChainage: number;
}

interface LayerOption {
  id: string;
  code: string;
  name: string;
  orderIndex: number;
  isActive: boolean;
}

export default function CreateRFIPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [packages, setPackages] = useState<PackageOption[]>([]);
  const [layers, setLayers] = useState<LayerOption[]>([]);

  const [packageId, setPackageId] = useState("");
  const [layerId, setLayerId] = useState("");
  const [startChainage, setStartChainage] = useState("10+000");
  const [endChainage, setEndChainage] = useState("10+500");
  const [workLocation, setWorkLocation] = useState("Full Width (LHS + RHS)");
  const [description, setDescription] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/packages").then((r) => r.json()),
      fetch("/api/layers").then((r) => r.json()),
    ]).then(([pkgData, layerData]) => {
      const pkgs: PackageOption[] = pkgData.packages ?? [];
      const lyrs: LayerOption[] = (layerData.layers ?? []).filter(
        (l: LayerOption) => l.isActive
      );
      setPackages(pkgs);
      setLayers(lyrs);
      if (pkgs.length > 0) setPackageId(pkgs[0].id);
      const wmm = lyrs.find((l) => l.code === "WMM");
      if (wmm) setLayerId(wmm.id);
      else if (lyrs.length > 0) setLayerId(lyrs[0].id);
    });
  }, []);

  const selectedPkg = packages.find((p) => p.id === packageId);
  const parsedStart = parseChainageClient(startChainage);
  const parsedEnd = parseChainageClient(endChainage);
  const validPreview =
    parsedStart !== null && parsedEnd !== null && parsedStart < parsedEnd;

  async function handleCreate(submitImmediately: boolean) {
    setServerError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/rfis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId,
          layerId,
          startChainage,
          endChainage,
          workLocation,
          description,
          submitImmediately,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error?.message ?? "Failed to create RFI";
        setServerError(msg);
        toast({
          title: submitImmediately ? "RFI Submission Rejected" : "Draft Error",
          description: msg,
          variant: "error",
        });
        return;
      }

      toast({
        title: submitImmediately
          ? `Submitted: ${data.rfi.rfiNumber}`
          : `Saved Draft: ${data.rfi.rfiNumber}`,
        description: "Layer dependency and chainage checks passed.",
        variant: "success",
      });
      router.push(`/rfis/${data.rfi.id}`);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell
      title="Create Request for Inspection (RFI)"
      subtitle="Submit a road stretch for quality inspection — enforced by server-side layer dependency & overlap checks"
    >
      <div className="mx-auto max-w-3xl space-y-6">
        {serverError && (
          <div className="flex items-start gap-3 rounded-md border border-red-300 border-l-4 border-l-red-600 bg-red-50 p-3.5 text-red-950">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wide">
                Server Validation Blocked Request
              </p>
              <p className="mt-1 font-mono text-xs text-red-800">{serverError}</p>
            </div>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>RFI Details & Chainage Stretch</CardTitle>
            <CardDescription>
              Use standard chainage notation (e.g., <code className="font-mono">10+000</code>) or integer metres (<code className="font-mono">10000</code>).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="package">Road Package</Label>
                <Select
                  id="package"
                  value={packageId}
                  onChange={(e) => setPackageId(e.target.value)}
                >
                  {packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name} ({formatChainageClient(p.startChainage)} to{" "}
                      {formatChainageClient(p.endChainage)})
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="layer">Construction Layer (Ordered 1 → 6)</Label>
                <Select
                  id="layer"
                  value={layerId}
                  onChange={(e) => setLayerId(e.target.value)}
                >
                  {layers.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.orderIndex}. {l.name} ({l.code})
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="startChainage">Start Chainage</Label>
                <Input
                  id="startChainage"
                  value={startChainage}
                  onChange={(e) => setStartChainage(e.target.value)}
                  placeholder="10+000"
                  className="font-mono"
                />
                {parsedStart !== null && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Internal metres: <span className="font-mono">{parsedStart} m</span>
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="endChainage">End Chainage</Label>
                <Input
                  id="endChainage"
                  value={endChainage}
                  onChange={(e) => setEndChainage(e.target.value)}
                  placeholder="10+500"
                  className="font-mono"
                />
                {parsedEnd !== null && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Internal metres: <span className="font-mono">{parsedEnd} m</span>
                  </p>
                )}
              </div>
            </div>

            {validPreview && (
              <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-900">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-blue-600" />
                  Requested Span:{" "}
                  <strong className="font-mono">
                    {formatChainageClient(parsedStart!)} to {formatChainageClient(parsedEnd!)}
                  </strong>
                </span>
                <span className="font-semibold">
                  {parsedEnd! - parsedStart!} m ({((parsedEnd! - parsedStart!) / 1000).toFixed(3)} km)
                </span>
              </div>
            )}

            {selectedPkg && (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <Info className="h-4 w-4 text-slate-500" />
                Package bounds:{" "}
                <span className="font-mono font-semibold">
                  {formatChainageClient(selectedPkg.startChainage)} to{" "}
                  {formatChainageClient(selectedPkg.endChainage)}
                </span>
              </div>
            )}

            <div>
              <Label htmlFor="workLocation">Carriageway / Location</Label>
              <Input
                id="workLocation"
                value={workLocation}
                onChange={(e) => setWorkLocation(e.target.value)}
                placeholder="e.g. LHS Carriageway, Full Width"
              />
            </div>

            <div>
              <Label htmlFor="description">Work & Material Description</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe layer thickness, compaction trials, mix design, and readiness for field testing..."
              />
            </div>

            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
              <Button
                type="button"
                variant="outline"
                loading={submitting}
                onClick={() => handleCreate(false)}
              >
                <Save className="h-4 w-4" />
                Save as Draft
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={submitting}
                onClick={() => handleCreate(true)}
              >
                <Send className="h-4 w-4" />
                Submit for Inspection
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
