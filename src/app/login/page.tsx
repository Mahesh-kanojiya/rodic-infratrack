"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Mail } from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { Button, Input, Label } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";

const DEMO_ACCOUNTS = [
  { role: "Admin", email: "admin@rodic.com", scope: "All Packages • Audit • Users" },
  { role: "Contractor (Apex)", email: "contractor@rodic.com", scope: "PKG-1 & PKG-3" },
  { role: "Contractor (Bharat)", email: "contractor2@rodic.com", scope: "PKG-2 Only" },
  { role: "Engineer 1", email: "engineer1@rodic.com", scope: "PKG-1 & PKG-2 Inspections" },
  { role: "Engineer 2", email: "engineer2@rodic.com", scope: "Concurrency & Variant B" },
  { role: "Project Manager", email: "pm@rodic.com", scope: "Planning & S-Curves" },
];

const PAVEMENT_LAYERS = [
  { idx: "06", code: "BC", name: "Bituminous Concrete", spec: "40mm Wearing Course" },
  { idx: "05", code: "DBM", name: "Dense Bituminous Macadam", spec: "60mm Binder Course" },
  { idx: "04", code: "WMM", name: "Wet Mix Macadam", spec: "250mm Base Course" },
  { idx: "03", code: "GSB", name: "Granular Sub-Base", spec: "200mm Grading-I" },
  { idx: "02", code: "SUBGRADE", name: "Prepared Subgrade", spec: "500mm • CBR > 8%" },
  { idx: "01", code: "EMBANKMENT", name: "Compacted Embankment", spec: "97% MDD Earthwork" },
];

export default function LoginPage() {
  const [email, setEmail] = useState("contractor@rodic.com");
  const [password, setPassword] = useState("Rodic@2026");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { refreshUser } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message ?? "Authentication failed");
      }
      await refreshUser();
      toast({
        title: `Signed in as ${data.user.name}`,
        description: `${data.user.role.replace("_", " ")} workspace ready`,
        variant: "success",
      });
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f1f3f6] lg:flex-row">
      {/* Left Architectural Engineering Specification Panel */}
      <div className="cad-grid-bg flex flex-col justify-between border-b border-slate-800 bg-[#111827] p-8 text-slate-200 lg:w-5/12 lg:border-b-0 lg:border-r lg:p-10">
        <div>
          <div className="flex items-center gap-3 border-b border-slate-800 pb-5">
            <div className="flex h-10 w-10 items-center justify-center rounded border border-amber-400/50 bg-[#1c2536] font-display text-sm font-bold text-amber-400">
              RI
            </div>
            <div>
              <p className="font-display text-base font-bold tracking-tight text-white">
                RODIC INFRATRACK
              </p>
              <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                Highway Quality &amp; Chainage Control
              </p>
            </div>
          </div>

          <div className="mt-8">
            <p className="font-mono text-[11px] uppercase tracking-widest text-amber-400">
              Corridor Execution Control
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold leading-snug text-white sm:text-3xl">
              Layer-by-layer RFI governance across every metre of carriageway.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              Built for highway supervision teams: strict integer-metre interval validation,
              atomic partial approvals, row-locked engineer sign-offs, and live planned-vs-actual tracking.
            </p>
          </div>

          {/* Pavement Cross-Section Stack */}
          <div className="mt-8 rounded border border-slate-700/80 bg-[#0d131f] p-4">
            <div className="mb-2.5 flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                Mandatory Pavement Layer Sequence
              </span>
              <span className="font-mono text-[10px] text-emerald-400">
                Bottom-Up Gate
              </span>
            </div>
            <div className="space-y-1.5">
              {PAVEMENT_LAYERS.map((l) => (
                <div
                  key={l.code}
                  className="flex items-center justify-between rounded-sm border border-slate-800 bg-[#141c2b] px-3 py-1.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[10px] font-bold text-amber-400">
                      L{l.idx}
                    </span>
                    <span className="font-semibold text-slate-100">{l.name}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">{l.spec}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-8 flex items-center justify-between border-t border-slate-800 pt-4 font-mono text-[10px] text-slate-500">
          <span>PKG-1 • PKG-2 • PKG-3</span>
          <span>CH 0+000 TO 40+000</span>
        </div>
      </div>

      {/* Right Sign-In & Tabular Demo Selector */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-5">
          <div className="rounded-md border border-slate-300 bg-white p-6">
            <div className="border-b border-slate-200 pb-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Sign in to Project Workspace
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Enter your assigned Rodic InfraTrack credentials below.
              </p>
            </div>

            {error && (
              <div className="mt-4 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <Label htmlFor="email">Email Address</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-8 font-mono text-xs"
                    placeholder="name@rodic.com"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-8"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" size="lg" loading={submitting}>
                Sign In to Console
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </div>

          {/* Demo Access Directory Table */}
          <div className="rounded-md border border-slate-300 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-700">
                Demo Directory (Click to Fill)
              </span>
              <span className="rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-[10px] text-slate-700">
                Pass: Rodic@2026
              </span>
            </div>
            <div className="divide-y divide-slate-200">
              {DEMO_ACCOUNTS.map((acc) => {
                const selected = email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword("Rodic@2026");
                      setError(null);
                    }}
                    className={`flex w-full items-center justify-between px-4 py-2 text-left text-xs transition ${
                      selected
                        ? "bg-blue-50/80 text-blue-950"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{acc.role}</p>
                      <p className="text-[11px] text-slate-500">{acc.scope}</p>
                    </div>
                    <span className="font-mono text-[11px] font-medium text-blue-700">
                      {acc.email}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
