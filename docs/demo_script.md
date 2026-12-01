# Demo Recording & Panel Presentation Script (3–5 Minutes)

**Application**: Rodic InfraTrack — Road Construction RFI & Progress Management System  
**URL**: `http://localhost:3000`  
**Demo Password (All Accounts)**: `Rodic@2026`

---

## Pre-Demo Checklist
1. Ensure application is running (`docker compose up --build` or `npm run dev`).
2. Log in as **Admin** (`admin@rodic.com`) and click **Reset Demo** in the top bar (or verify fresh seed) so `PKG-1` has the exact baseline:
   - `Embankment` `0+000 – 12+000` Approved
   - `Subgrade` `0+000 – 12+000` Approved (>30 days ago)
   - `GSB` Approved on `0+000 – 2+000`, `10+000 – 10+500`, and `10+700 – 11+000`
   - `WMM` `0.000 km` Approved; `PKG-1/WMM/0001` (`0+000 – 1+000`) in `INSPECTED` state.

---

## Minute 0:00 – 0:45 | Introduction & Executive Dashboard
- Open `/login` and show the 4 enterprise roles (`ADMIN`, `CONTRACTOR`, `ENGINEER`, `PROJECT_MANAGER`).
- Sign in as **Project Manager** (`pm@rodic.com`) or **Contractor** (`contractor@rodic.com`).
- Walk through **Main Dashboard**:
  - Highlight live KPIs (Active Packages, Pending Inspections, Approved Count, Stuck & At-Risk Alerts).
  - Show **Chainage Strip View** (`/strip-view`) for `PKG-1`, zooming into `9+500 to 11+500` so the panel clearly sees the GSB gap between `10+500` and `10+700`.

## Minute 0:45 – 1:45 | Panel Test 1 — Layer Dependency Gap Detection
- Sign in as **Contractor** (`contractor@rodic.com`).
- Navigate to **Create RFI** (`/rfis/new`).
- Select `PKG-1`, Layer `4. WMM`, Start `10+000`, End `11+000`.
- Click **Submit for Inspection**.
- **Point out to the panel**: The server rejects the request (HTTP 422) with the exact missing stretch:
  > `"GSB not approved on 10+500 to 10+700"`
- Emphasize that this validation runs on integer metres inside PostgreSQL transactions, not just start/end points or frontend checks.

## Minute 1:45 – 2:55 | Panel Test 2 — Partial Approval & Exact Progress Calculation
- Still on **Create RFI** (`/rfis/new`), change End Chainage to `10+500` (where GSB is continuously approved) and submit.
- Note that WMM approved progress on `PKG-1` remains **0.000 km** while the RFI is `SUBMITTED` / `SCHEDULED` / `INSPECTED`.
- Sign in as **Engineer 1** (`engineer1@rodic.com`), open **Inspections** (`/inspections`), Schedule and Mark Inspected for `PKG-1/WMM/0003`.
- Click **Partial Approve**:
  - Approved: `10+000 to 10+300`
  - Rejected: `10+300 to 10+500` (Reason: *"Edge compaction below 98% MDD"*)
- Commit Partial Approval.
- Show the RFI Detail page:
  - Approved segment (`0.300 km`), Rejected segment (`0.200 km`), and auto-created draft revision `PKG-1/WMM/0003/R1`.
- Return to Dashboard / Analytics and verify `PKG-1` WMM actual approved progress = **0.300 km**.

## Minute 2:55 – 3:45 | Panel Test 3 — Concurrent Engineer Sign-Off
- Open two browser windows (normal + Incognito):
  - Window A: `engineer1@rodic.com` → Open `PKG-1/WMM/0001` (`INSPECTED`, `v1`).
  - Window B: `engineer2@rodic.com` → Open the same `PKG-1/WMM/0001` (`INSPECTED`, `v1`).
- Click **Approve Full** in both windows simultaneously.
- **Point out**: Window A succeeds (`APPROVED`, `v2`), while Window B receives the HTTP 409 Conflict banner:
  > `"Conflict: This RFI has already been processed by another engineer. Refresh to see the latest status."`

## Minute 3:45 – 4:30 | Variant B, Stuck Stretches & Analytics
- On any approved lower-layer segment (e.g. `PKG-1/GSB/0002`), demonstrate **Revoke Approval (Variant B)** with a mandatory lab failure reason → show intersecting upper-layer WMM RFI immediately flagged `AT_RISK` (orange in Strip View) and progress recalculated without deleting history.
- Open **Stuck Stretches** (`/stuck-stretches`) to show the >30-day unstarted GSB stretches and >48-hour overdue RFI alerts.
- Open **Progress Analytics** (`/analytics`) and **Audit Logs** (`/audit-logs`, as Admin) to conclude with full traceability.
