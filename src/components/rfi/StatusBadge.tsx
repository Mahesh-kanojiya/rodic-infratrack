import React from "react";
import { cn } from "@/lib/utils";

const RFI_STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700 border-slate-300",
  SUBMITTED: "bg-blue-50 text-blue-800 border-blue-300",
  SCHEDULED: "bg-indigo-50 text-indigo-800 border-indigo-300",
  INSPECTED: "bg-cyan-50 text-cyan-800 border-cyan-300",
  APPROVED: "bg-emerald-50 text-emerald-800 border-emerald-300",
  PARTLY_APPROVED: "bg-teal-50 text-teal-800 border-teal-300",
  REJECTED: "bg-red-50 text-red-800 border-red-300",
};

const ROLE_STYLES: Record<string, string> = {
  ADMIN: "bg-slate-800 text-slate-100 border-slate-700",
  CONTRACTOR: "bg-blue-950/60 text-blue-200 border-blue-700/60",
  ENGINEER: "bg-emerald-950/60 text-emerald-200 border-emerald-700/60",
  PROJECT_MANAGER: "bg-amber-950/60 text-amber-200 border-amber-700/60",
};

const ROLE_LIGHT_STYLES: Record<string, string> = {
  ADMIN: "bg-slate-100 text-slate-800 border-slate-300",
  CONTRACTOR: "bg-blue-50 text-blue-800 border-blue-200",
  ENGINEER: "bg-emerald-50 text-emerald-800 border-emerald-200",
  PROJECT_MANAGER: "bg-amber-50 text-amber-800 border-amber-300",
};

export function RFIStatusBadge({
  status,
  isAtRisk,
}: {
  status: string;
  isAtRisk?: boolean;
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1">
      <span
        className={cn(
          "inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider",
          RFI_STATUS_STYLES[status] ?? "bg-slate-100 text-slate-700 border-slate-300"
        )}
      >
        {status.replace("_", " ")}
      </span>
      {isAtRisk && (
        <span className="inline-flex items-center rounded border border-orange-400 bg-orange-50 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-orange-800">
          AT RISK
        </span>
      )}
    </div>
  );
}

export function RoleBadge({
  role,
  dark = false,
}: {
  role: string;
  dark?: boolean;
}) {
  const palette = dark ? ROLE_STYLES : ROLE_LIGHT_STYLES;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider",
        palette[role] ?? "bg-slate-100 text-slate-700 border-slate-300"
      )}
    >
      {role.replace("_", " ")}
    </span>
  );
}
