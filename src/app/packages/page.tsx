"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Layers, Plus, Route, UserPlus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthContext";
import { invalidateClientCache } from "@/lib/client-cache";
import { RoleBadge } from "@/components/rfi/StatusBadge";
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
  Select,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import {
  formatChainageRangeClient,
  formatLengthKm,
} from "@/lib/chainage-client";

export default function PackagesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";

  const [packages, setPackages] = useState<any[]>([]);
  const [layers, setLayers] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [startChainage, setStartChainage] = useState("0+000");
  const [endChainage, setEndChainage] = useState("20+000");

  const [assignPkgId, setAssignPkgId] = useState<string | null>(null);
  const [assignMode, setAssignMode] = useState<"USER" | "COMPANY">("USER");
  const [assignUserId, setAssignUserId] = useState("");
  const [assignCompanyId, setAssignCompanyId] = useState("");
  const [assignRole, setAssignRole] = useState("ENGINEER");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pkgRes, layerRes] = await Promise.all([
        fetch("/api/packages", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/layers", { cache: "no-store" }).then((r) => r.json()),
      ]);
      setPackages(pkgRes.packages ?? []);
      setLayers(layerRes.layers ?? []);

      if (isAdmin) {
        const [uRes, cRes] = await Promise.all([
          fetch("/api/users").then((r) => r.json()),
          fetch("/api/companies").then((r) => r.json()),
        ]);
        setUsers(uRes.users ?? []);
        setCompanies(cRes.companies ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (user) loadData();
  }, [user, loadData]);

  async function handleCreatePackage(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/packages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, name, description, startChainage, endChainage }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message ?? "Failed to create package");
      invalidateClientCache();
      toast({ title: `Created ${data.package.code}`, variant: "success" });
      setCreateOpen(false);
      setCode("");
      setName("");
      setDescription("");
      await loadData();
    } catch (err) {
      toast({
        title: "Package Error",
        description: err instanceof Error ? err.message : "Failed",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    if (!assignPkgId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/packages/${assignPkgId}/assignments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          assignMode === "USER"
            ? { userId: assignUserId, role: assignRole }
            : { companyId: assignCompanyId, role: "CONTRACTOR" }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message ?? "Assignment failed");
      toast({ title: "Package Assignment Added", variant: "success" });
      setAssignPkgId(null);
      await loadData();
    } catch (err) {
      toast({
        title: "Assignment Error",
        description: err instanceof Error ? err.message : "Failed",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function moveLayer(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= layers.length) return;
    const copy = [...layers];
    const temp = copy[index];
    copy[index] = copy[target];
    copy[target] = temp;
    const reordered = copy.map((l, idx) => ({
      id: l.id,
      code: l.code,
      name: l.name,
      orderIndex: idx + 1,
      description: l.description ?? undefined,
      isActive: l.isActive,
    }));

    const res = await fetch("/api/layers", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ layers: reordered }),
    });
    const data = await res.json();
    if (res.ok) {
      invalidateClientCache();
      setLayers(data.layers);
      toast({ title: "Layer Order Updated", variant: "success" });
    } else {
      toast({
        title: "Layer Update Failed",
        description: data.error?.message ?? "Error",
        variant: "error",
      });
    }
  }

  return (
    <AppShell
      title="Road Packages & Construction Layers"
      subtitle="Manage corridor packages, chainage boundaries, team assignments, and ordered pavement layers"
      actions={
        isAdmin && (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New Package
          </Button>
        )
      }
    >
      {loading ? (
        <LoadingState label="Loading packages and construction layers..." />
      ) : (
        <div className="space-y-6">
          {/* Packages */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {packages.map((pkg) => (
              <Card key={pkg.id}>
                <CardHeader className="flex flex-row items-start justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Route className="h-4 w-4 text-blue-600" />
                      {pkg.code} — {pkg.name}
                    </CardTitle>
                    <CardDescription className="font-mono">
                      {formatChainageRangeClient(pkg.startChainage, pkg.endChainage)} (
                      {formatLengthKm(pkg.startChainage, pkg.endChainage)}) • {pkg._count?.rfis ?? 0} RFIs
                    </CardDescription>
                  </div>
                  {isAdmin && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setAssignPkgId(pkg.id);
                        if (users.length > 0) setAssignUserId(users[0].id);
                        if (companies.length > 0) setAssignCompanyId(companies[0].id);
                      }}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Assign
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {pkg.description && <p className="text-slate-600">{pkg.description}</p>}
                  <div>
                    <p className="mb-1.5 font-semibold uppercase tracking-wider text-slate-500">
                      Assigned Stakeholders
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {pkg.assignments.map((a: any) => (
                        <div
                          key={a.id}
                          className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1"
                        >
                          <span className="font-medium text-slate-800">
                            {a.company ? a.company.name : a.user?.name}
                          </span>
                          <RoleBadge role={a.role} />
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Construction Layers Order */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-blue-600" />
                Construction Layer Sequence (Bottom → Top Dependency Chain)
              </CardTitle>
              <CardDescription>
                Upper layers require 100% continuous approved coverage on the immediately preceding layer
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-slate-100">
                {layers.map((layer, idx) => (
                  <div
                    key={layer.id}
                    className="flex items-center justify-between px-5 py-3 text-sm"
                  >
                    <div className="flex items-center gap-4">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                        {layer.orderIndex}
                      </span>
                      <div>
                        <p className="font-semibold text-slate-900">
                          {layer.name}{" "}
                          <span className="ml-1 font-mono text-xs text-slate-400">
                            ({layer.code})
                          </span>
                        </p>
                        {layer.description && (
                          <p className="text-xs text-slate-500">{layer.description}</p>
                        )}
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={idx === 0}
                          onClick={() => moveLayer(idx, -1)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={idx === layers.length - 1}
                          onClick={() => moveLayer(idx, 1)}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Road Package"
      >
        <form onSubmit={handleCreatePackage} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Package Code</Label>
              <Input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="PKG-4"
              />
            </div>
            <div>
              <Label>Package Name</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="NH-48 Corridor Package 4"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Start Chainage</Label>
              <Input
                required
                value={startChainage}
                onChange={(e) => setStartChainage(e.target.value)}
                className="font-mono"
              />
            </div>
            <div>
              <Label>End Chainage</Label>
              <Input
                required
                value={endChainage}
                onChange={(e) => setEndChainage(e.target.value)}
                className="font-mono"
              />
            </div>
          </div>
          <div>
            <Label>Description</Label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional scope summary..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Create Package
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(assignPkgId)}
        onClose={() => setAssignPkgId(null)}
        title="Assign Contractor Company or Staff"
      >
        <form onSubmit={handleAssign} className="space-y-4">
          <div>
            <Label>Assignment Type</Label>
            <Select
              value={assignMode}
              onChange={(e) => setAssignMode(e.target.value as "USER" | "COMPANY")}
            >
              <option value="USER">Engineer / Project Manager (User)</option>
              <option value="COMPANY">Contractor Company</option>
            </Select>
          </div>

          {assignMode === "USER" ? (
            <>
              <div>
                <Label>User</Label>
                <Select value={assignUserId} onChange={(e) => setAssignUserId(e.target.value)}>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Assigned Role</Label>
                <Select value={assignRole} onChange={(e) => setAssignRole(e.target.value)}>
                  <option value="ENGINEER">Engineer</option>
                  <option value="PROJECT_MANAGER">Project Manager</option>
                </Select>
              </div>
            </>
          ) : (
            <div>
              <Label>Contractor Company</Label>
              <Select
                value={assignCompanyId}
                onChange={(e) => setAssignCompanyId(e.target.value)}
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAssignPkgId(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Assignment
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
