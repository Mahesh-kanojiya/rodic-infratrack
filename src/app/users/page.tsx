"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Edit2, UserPlus, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RoleBadge } from "@/components/rfi/StatusBadge";
import {
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  LoadingState,
  Modal,
  Select,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";

export default function UsersPage() {
  const { toast } = useToast();
  const [users, setUsers] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("Rodic@2026");
  const [role, setRole] = useState("ENGINEER");
  const [companyId, setCompanyId] = useState("");
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [uRes, cRes] = await Promise.all([
        fetch("/api/users", { cache: "no-store" }),
        fetch("/api/companies", { cache: "no-store" }),
      ]);
      const uData = await uRes.json();
      if (!uRes.ok) throw new Error(uData.error?.message ?? "Access denied");
      const cData = await cRes.json();
      setUsers(uData.users ?? []);
      setCompanies(cData.companies ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          role,
          companyId: role === "CONTRACTOR" ? companyId : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message ?? "Failed to create user");
      toast({ title: `Created user ${data.user.email}`, variant: "success" });
      setCreateOpen(false);
      setName("");
      setEmail("");
      await loadAll();
    } catch (err) {
      toast({
        title: "Create User Error",
        description: err instanceof Error ? err.message : "Failed",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/users/${editingUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editingUser.name,
          role: editingUser.role,
          companyId: editingUser.role === "CONTRACTOR" ? editingUser.companyId : null,
          isActive: editingUser.isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message ?? "Failed to update user");
      toast({ title: `Updated ${data.user.name}`, variant: "success" });
      setEditingUser(null);
      await loadAll();
    } catch (err) {
      toast({
        title: "Update Error",
        description: err instanceof Error ? err.message : "Failed",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="User & Role Management"
      subtitle="Administer user accounts, RBAC roles, contractor company affiliations, and account status"
      actions={
        !error && (
          <Button
            size="sm"
            onClick={() => {
              if (companies.length > 0) setCompanyId(companies[0].id);
              setCreateOpen(true);
            }}
          >
            <UserPlus className="h-4 w-4" />
            Add User
          </Button>
        )
      }
    >
      {error ? (
        <EmptyState
          icon={<Users className="h-6 w-6 text-red-500" />}
          title="Admin Access Required"
          description={error}
        />
      ) : loading ? (
        <LoadingState label="Loading user directory..." />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Company</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3 font-semibold text-slate-900">{u.name}</td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600">{u.email}</td>
                    <td className="px-5 py-3">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      {u.company?.name ?? "—"}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          u.isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {u.isActive ? "Active" : "Deactivated"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingUser({ ...u })}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create User">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <Label>Full Name</Label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label>Email</Label>
            <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <Label>Initial Password</Label>
            <Input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div>
            <Label>Role</Label>
            <Select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="ADMIN">Admin</option>
              <option value="CONTRACTOR">Contractor</option>
              <option value="ENGINEER">Engineer</option>
              <option value="PROJECT_MANAGER">Project Manager</option>
            </Select>
          </div>
          {role === "CONTRACTOR" && (
            <div>
              <Label>Contractor Company</Label>
              <Select value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Create User
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={`Edit User — ${editingUser?.email ?? ""}`}
      >
        {editingUser && (
          <form onSubmit={handleUpdate} className="space-y-4">
            <div>
              <Label>Name</Label>
              <Input
                required
                value={editingUser.name}
                onChange={(e) =>
                  setEditingUser({ ...editingUser, name: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Role</Label>
              <Select
                value={editingUser.role}
                onChange={(e) =>
                  setEditingUser({ ...editingUser, role: e.target.value })
                }
              >
                <option value="ADMIN">Admin</option>
                <option value="CONTRACTOR">Contractor</option>
                <option value="ENGINEER">Engineer</option>
                <option value="PROJECT_MANAGER">Project Manager</option>
              </Select>
            </div>
            {editingUser.role === "CONTRACTOR" && (
              <div>
                <Label>Contractor Company</Label>
                <Select
                  value={editingUser.companyId ?? ""}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, companyId: e.target.value })
                  }
                >
                  <option value="">Select company</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={editingUser.isActive}
                onChange={(e) =>
                  setEditingUser({ ...editingUser, isActive: e.target.checked })
                }
              />
              <span>Account Active</span>
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save Changes
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </AppShell>
  );
}
