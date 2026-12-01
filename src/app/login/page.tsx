"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Lock, Mail, ArrowRight } from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { Button, Input, Label } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";

const DEMO_ACCOUNTS = [
  { role: "Admin", email: "admin@rodic.com", desc: "Users, packages, layers, audit logs" },
  { role: "Contractor (Apex)", email: "contractor@rodic.com", desc: "PKG-1 & PKG-3 RFIs and revisions" },
  { role: "Contractor (Bharat)", email: "contractor2@rodic.com", desc: "PKG-2 RFIs and revisions" },
  { role: "Engineer 1", email: "engineer1@rodic.com", desc: "Inspect, approve, partial approve" },
  { role: "Engineer 2", email: "engineer2@rodic.com", desc: "Concurrency & Variant B testing" },
  { role: "Project Manager", email: "pm@rodic.com", desc: "Monthly plans, P vs A, stuck stretches" },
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
        title: `Welcome, ${data.user.name}`,
        description: `Signed in as ${data.user.role.replace("_", " ")}`,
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
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Left Industrial Hero Panel */}
      <div className="flex flex-col justify-between bg-navy-900 p-8 text-white lg:w-5/12 lg:p-12">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 shadow-lg">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Rodic InfraTrack</h1>
              <p className="text-xs text-slate-400">Road Construction RFI & Progress System</p>
            </div>
          </div>

          <div className="mt-12 space-y-4">
            <span className="inline-block rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
              Highway Infrastructure Execution Platform
            </span>
            <h2 className="text-3xl font-bold leading-tight">
              Chainage-verified quality gates from Embankment to Wearing Course.
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              Enforce strict 6-layer construction dependencies, atomic partial approvals,
              row-locked engineer concurrency, real-time strip visualization, and
              planned-versus-actual tracking across every corridor package.
            </p>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-3 border-t border-white/10 pt-6 text-xs text-slate-300">
          <div className="rounded-lg bg-navy-800/70 p-3">
            <p className="font-semibold text-white">6-Layer Engine</p>
            <p className="mt-1 text-slate-400">Embankment → Subgrade → GSB → WMM → DBM → BC</p>
          </div>
          <div className="rounded-lg bg-navy-800/70 p-3">
            <p className="font-semibold text-white">Metre-Exact Intervals</p>
            <p className="mt-1 text-slate-400">Zero double-counting & exact gap detection</p>
          </div>
        </div>
      </div>

      {/* Right Sign-In & Demo Quick-Fill */}
      <div className="flex flex-1 items-center justify-center bg-slate-50 p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">Sign in to InfraTrack</h2>
            <p className="mt-1 text-xs text-slate-500">
              Authenticate with your corporate credentials or select a demo persona below.
            </p>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <Label htmlFor="email">Corporate Email</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-9"
                    placeholder="name@rodic.com"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" size="lg" loading={submitting}>
                Sign In
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </div>

          {/* Demo Credential Cards */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Demo Panel Credentials
              </p>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-mono text-slate-600">
                Pass: Rodic@2026
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword("Rodic@2026");
                    setError(null);
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-left transition hover:border-blue-300 hover:bg-blue-50/60"
                >
                  <p className="text-xs font-semibold text-slate-900">{acc.role}</p>
                  <p className="truncate text-[11px] font-mono text-blue-700">{acc.email}</p>
                  <p className="mt-0.5 truncate text-[10px] text-slate-500">{acc.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
