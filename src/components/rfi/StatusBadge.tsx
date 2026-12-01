import React from "react";
import { cn } from "@/lib/utils";

const RFI_STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
  SUBMITTED: "bg-blue-50 text-blue-700 border-blue-200",
  SCHEDULED: "bg-indigo-50 text-indigo-700 border-indigo-200",
  INSPECTED: "bg-cyan-50 text-cyan-700 border-cyan-200",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PARTLY_APPROVED: "bg-teal-50 text-teal-700 border-teal-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
};

const ROLE_STYLES: Record<string, string> = {
  ADMIN: "bg-purple-50 text-purple-700 border-purple-200",
  CONTRACTOR: "bg-blue-50 text-blue-700 border-blue-200",
  ENGINEER: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PROJECT_MANAGER: "bg-amber-50 text-amber-800 border-amber-200",
};

export function RFIStatusBadge({
  status,
  isAtRisk,
}: {
  status: string;
  isAtRisk?: boolean;
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={cn(
          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide",
          RFI_STATUS_STYLES[status] ?? "bg-slate-100 text-slate-700 border-slate-200"
        )}
      >
        {status.replace("_", " ")}
      </span>
      {isAtRisk && (
        <span className="inline-flex items-center rounded-full border border-orange-300 bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700">
          AT RISK
        </span>
      )}
    </div>
  );
}

export function RoleBadge({ role }: { role: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold",
        ROLE_STYLES[role] ?? "bg-slate-100 text-slate-700 border-slate-200"
      )}
    >
      {role.replace("_", " ")}
    </span>
  );
}
