import PptxGenJS from "pptxgenjs";
import path from "path";

const pptx = new PptxGenJS();
pptx.layout = "LAYOUT_16x9";
pptx.author = "Rodic InfraTrack Engineering";
pptx.title = "Rodic InfraTrack – Road Construction RFI & Progress Management System";

const NAVY = "0B1629";
const NAVY_MID = "112240";
const BLUE = "2563EB";
const GREEN = "10B981";
const RED = "EF4444";
const ORANGE = "F97316";
const SLATE = "475569";
const LIGHT = "F8FAFC";
const BORDER = "CBD5E1";

function addHeader(slide, slideNum, title, subtitle) {
  slide.background = { color: LIGHT };
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: "100%",
    h: 1.05,
    fill: { color: NAVY },
  });
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 1.05,
    w: "100%",
    h: 0.05,
    fill: { color: BLUE },
  });
  slide.addText(title, {
    x: 0.55,
    y: 0.16,
    w: 11.2,
    h: 0.42,
    fontSize: 22,
    bold: true,
    color: "FFFFFF",
    fontFace: "Segoe UI",
  });
  slide.addText(subtitle, {
    x: 0.55,
    y: 0.60,
    w: 11.2,
    h: 0.30,
    fontSize: 12,
    color: "94A3B8",
    fontFace: "Segoe UI",
  });
  slide.addText(`Rodic InfraTrack  |  Slide ${slideNum} / 12`, {
    x: 0.55,
    y: 7.12,
    w: 12.2,
    h: 0.25,
    fontSize: 9,
    color: "64748B",
    align: "right",
    fontFace: "Segoe UI",
  });
}

function addCard(slide, x, y, w, h, title, bullets, accentColor = BLUE) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.08,
    fill: { color: "FFFFFF" },
    line: { color: BORDER, width: 1 },
  });
  slide.addShape(pptx.ShapeType.rect, {
    x,
    y,
    w,
    h: 0.07,
    fill: { color: accentColor },
  });
  slide.addText(title, {
    x: x + 0.18,
    y: y + 0.16,
    w: w - 0.36,
    h: 0.34,
    fontSize: 13.5,
    bold: true,
    color: NAVY,
    fontFace: "Segoe UI",
  });
  const textItems = bullets.map((b) => ({
    text: b,
    options: { bullet: true, breakLine: true, fontSize: 11, color: SLATE, paraSpaceAfter: 5 },
  }));
  slide.addText(textItems, {
    x: x + 0.18,
    y: y + 0.54,
    w: w - 0.36,
    h: h - 0.68,
    valign: "top",
    fontFace: "Segoe UI",
  });
}

// ---------------------------------------------------------------------------
// Slide 1: Cover & Problem Statement
// ---------------------------------------------------------------------------
{
  const s = pptx.addSlide();
  s.background = { color: NAVY };
  s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.22, h: "100%", fill: { color: BLUE } });

  s.addText("RODIC INFRATRACK", {
    x: 0.8,
    y: 1.0,
    w: 11,
    h: 0.4,
    fontSize: 14,
    bold: true,
    color: "60A5FA",
    letterSpacing: 3,
    fontFace: "Segoe UI",
  });
  s.addText("Road Construction RFI &\nProgress Management System", {
    x: 0.8,
    y: 1.5,
    w: 11.4,
    h: 1.6,
    fontSize: 38,
    bold: true,
    color: "FFFFFF",
    fontFace: "Segoe UI",
  });
  s.addText(
    "Chainage-verified quality gates, 6-layer construction dependencies, atomic partial approvals, concurrency-locked sign-offs, and planned-vs-actual corridor analytics.",
    {
      x: 0.8,
      y: 3.35,
      w: 10.6,
      h: 0.8,
      fontSize: 15,
      color: "CBD5E1",
      fontFace: "Segoe UI",
    }
  );

  const problems = [
    ["Manual Spreadsheets", "Disconnected RFI logs allow upper layers before lower-layer clearance."],
    ["Double-Counting Risk", "Overlapping or rejected stretches distort actual executed km."],
    ["Race Conditions", "Simultaneous engineer approvals risk duplicate sign-offs & audit gaps."],
    ["Blind Spots", "Stalled stretches (>30d) & overdue inspections (>48h) go undetected."],
  ];
  problems.forEach(([t, d], idx) => {
    const px = 0.8 + idx * 3.0;
    s.addShape(pptx.ShapeType.roundRect, {
      x: px,
      y: 4.65,
      w: 2.8,
      h: 1.85,
      rectRadius: 0.08,
      fill: { color: NAVY_MID },
      line: { color: "1E3A5F", width: 1 },
    });
    s.addText(t, {
      x: px + 0.16,
      y: 4.82,
      w: 2.48,
      h: 0.35,
      fontSize: 13,
      bold: true,
      color: "93C5FD",
      fontFace: "Segoe UI",
    });
    s.addText(d, {
      x: px + 0.16,
      y: 5.22,
      w: 2.48,
      h: 1.1,
      fontSize: 11,
      color: "E2E8F0",
      fontFace: "Segoe UI",
    });
  });
}

// ---------------------------------------------------------------------------
// Slide 2: Proposed Solution
// ---------------------------------------------------------------------------
{
  const s = pptx.addSlide();
  addHeader(s, 2, "Proposed Solution — Rodic InfraTrack", "End-to-end engineering controls backed by PostgreSQL ACID transactions");

  addCard(s, 0.55, 1.4, 5.95, 2.55, "Server-Enforced Quality & Chainage Gates", [
    "Integer-metre interval engine prevents gap bypass and overlap submissions.",
    "6-layer highway dependency chain: Embankment → Subgrade → GSB → WMM → DBM → BC.",
    "Exact missing sub-stretch errors (e.g. 'GSB not approved on 10+500 to 10+700').",
    "Strict server-side RFI state machine with role & company isolation.",
  ], BLUE);

  addCard(s, 6.8, 1.4, 5.95, 2.55, "Atomic Partial Approval & Variant B", [
    "Split inspected RFIs into Approved & Rejected stretches in one DB transaction.",
    "Auto-creates linked revision RFIs (PKG-1/WMM/0003/R1) for rejected portions.",
    "Only ACTIVE approved segments count toward progress — zero double-counting.",
    "Variant B revocations preserve history & flag dependent upper layers AT_RISK.",
  ], GREEN);

  addCard(s, 0.55, 4.2, 5.95, 2.55, "Concurrency & Audit Compliance", [
    "PostgreSQL SELECT ... FOR UPDATE row locking + optimistic version check.",
    "Simultaneous approvals: exactly 1 engineer succeeds; 2nd gets 409 Conflict.",
    "Immutable append-only AuditLog with before/after JSON snapshots.",
    "Persistent role-targeted notifications for submissions, revisions, and alerts.",
  ], ORANGE);

  addCard(s, 6.8, 4.2, 5.95, 2.55, "Visibility & Delay Intelligence", [
    "Interactive 6-layer proportional Chainage Strip View with click-to-inspect drawer.",
    "Monthly baseline planning & Recharts Planned vs Actual S-curves.",
    "Automated detection of >30-day idle stretches & >48-hour overdue inspections.",
    "One-command Docker Compose startup with automated migrations & demo seed.",
  ], NAVY);
}

// ---------------------------------------------------------------------------
// Slide 3: Technology Stack
// ---------------------------------------------------------------------------
{
  const s = pptx.addSlide();
  addHeader(s, 3, "Technology Stack & Engineering Rationale", "Modern, type-safe, container-ready full-stack architecture");

  const rows = [
    [
      { text: "Layer", options: { bold: true, fill: { color: NAVY }, color: "FFFFFF" } },
      { text: "Technologies", options: { bold: true, fill: { color: NAVY }, color: "FFFFFF" } },
      { text: "Architectural Rationale", options: { bold: true, fill: { color: NAVY }, color: "FFFFFF" } },
    ],
    ["Frontend", "Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Radix UI, Recharts, Lucide", "Unified full-stack routing, end-to-end type safety, clean industrial UI, and interactive SVG charts."],
    ["Backend API", "Next.js Route Handlers (REST), Zod", "Modular monolith separation with strict runtime input validation before service execution."],
    ["Database & ORM", "PostgreSQL 16 + Prisma ORM", "ACID transactions, SELECT ... FOR UPDATE row locking, composite unique constraints, and typed queries."],
    ["Auth & Security", "bcryptjs, HMAC-SHA256 HTTP-Only Cookies, RBAC", "Tamper-evident stateless session cookies unreachable from client JS + package/company scoping."],
    ["QA & Infra", "Vitest, Docker, Docker Compose", "Fast unit & DB integration tests + reproducible single-command deployment (docker compose up --build)."],
  ];

  s.addTable(rows, {
    x: 0.55,
    y: 1.45,
    w: 12.2,
    colW: [1.8, 4.4, 6.0],
    rowH: [0.48, 0.92, 0.85, 0.92, 0.85, 0.85],
    border: { pt: 1, color: BORDER },
    fontSize: 11.5,
    fontFace: "Segoe UI",
    valign: "middle",
    fill: { color: "FFFFFF" },
  });
}

// ---------------------------------------------------------------------------
// Slide 4: System Architecture
// ---------------------------------------------------------------------------
{
  const s = pptx.addSlide();
  addHeader(s, 4, "System Architecture — Modular Monolith", "Strict separation between UI, REST validation, domain engines, and PostgreSQL");

  const layers = [
    { x: 0.6, y: 1.45, w: 12.1, h: 1.0, title: "Presentation Layer — 15 Role-Aware Next.js Pages", sub: "Dashboard • RFI Register • Inspection Workspace • Partial Approval • Chainage Strip • Analytics • Planning • Stuck Stretches • Admin", color: BLUE },
    { x: 0.6, y: 2.65, w: 12.1, h: 0.95, title: "REST API & Security Boundary — Route Handlers + Zod + Auth/RBAC Guard", sub: "HTTP-Only Session Verification • Role Checks (4 Roles) • Company & Package Scoping • Centralized Error Handler", color: NAVY_MID },
    { x: 0.6, y: 3.85, w: 12.1, h: 1.7, title: "Core Domain Engines (src/modules/)", sub: "Chainage Engine | Layer Dependency Engine | RFI State Machine | Partial Approval Engine | Concurrency Lock | Variant B | Progress & Strip | Planning | Stuck Stretches | Audit & Notifications", color: GREEN },
    { x: 0.6, y: 5.75, w: 12.1, h: 1.05, title: "Persistence Layer — PostgreSQL 16 + Prisma ORM", sub: "Normalized 14-Model Schema • Integer-Metre Bounds • Row-Level FOR UPDATE Locks • Append-Only AuditLog", color: NAVY },
  ];

  layers.forEach((l) => {
    s.addShape(pptx.ShapeType.roundRect, {
      x: l.x,
      y: l.y,
      w: l.w,
      h: l.h,
      rectRadius: 0.08,
      fill: { color: "FFFFFF" },
      line: { color: l.color, width: 1.5 },
    });
    s.addShape(pptx.ShapeType.rect, { x: l.x, y: l.y, w: 0.14, h: l.h, fill: { color: l.color } });
    s.addText(l.title, {
      x: l.x + 0.3,
      y: l.y + 0.12,
      w: l.w - 0.5,
      h: 0.35,
      fontSize: 13.5,
      bold: true,
      color: NAVY,
      fontFace: "Segoe UI",
    });
    s.addText(l.sub, {
      x: l.x + 0.3,
      y: l.y + 0.48,
      w: l.w - 0.5,
      h: l.h - 0.55,
      fontSize: 11,
      color: SLATE,
      fontFace: "Segoe UI",
    });
  });
}

// ---------------------------------------------------------------------------
// Slide 5: Database Design
// ---------------------------------------------------------------------------
{
  const s = pptx.addSlide();
  addHeader(s, 5, "Database Design (14 Normalized PostgreSQL Models)", "Integer-metre chainages, explicit revision lineage, and segment-level tracking");

  addCard(s, 0.55, 1.4, 3.85, 2.55, "Organization & Access", [
    "Company: Contractor entities",
    "User: 4 RBAC roles + bcrypt hash",
    "Package: Configurable start/end (m)",
    "PackageAssignment: Scopes staff & contractor companies to packages",
  ], BLUE);

  addCard(s, 4.72, 1.4, 3.85, 2.55, "RFI & Revision Lineage", [
    "ConstructionLayer: Ordered 1..6",
    "RFI: rfiNumber, version, isAtRisk, status",
    "RFIRevision: Links parent & /R1, /R2",
    "RFIStatusHistory: Full transition log",
  ], GREEN);

  addCard(s, 8.9, 1.4, 3.85, 2.55, "Inspections & Segments", [
    "Inspection: Scheduled & field outcome",
    "ApprovalSegment: ACTIVE | REVOKED",
    "RejectionSegment: Reason & range",
    "Preserves full history on revocation",
  ], ORANGE);

  addCard(s, 0.55, 4.2, 5.95, 2.5, "Planning & Governance", [
    "MonthlyProgressPlan: Unique (packageId, layerId, month), Decimal(10,3) plannedKm",
    "AuditLog: Append-only JSON old/new snapshots for all state & admin changes",
    "Notification: Persistent role alerts linked to entityId",
  ], NAVY);

  addCard(s, 6.8, 4.2, 5.95, 2.5, "Key Integrity & Index Guarantees", [
    "All chainage fields stored as exact integer metres (no float drift).",
    "Composite indexes on (packageId, layerId, status) for fast interval scans.",
    "Unique constraints on rfiNumber, package code, layer orderIndex, and monthly plan keys.",
  ], RED);
}

// ---------------------------------------------------------------------------
// Slide 6: RFI Workflow & State Machine
// ---------------------------------------------------------------------------
{
  const s = pptx.addSlide();
  addHeader(s, 6, "RFI Workflow & Server-Side State Machine", "Every state transition validates role authorization, status rules, and business constraints");

  const states = [
    { label: "DRAFT", sub: "Contractor saves", color: "64748B" },
    { label: "SUBMITTED", sub: "Layer & overlap checks", color: BLUE },
    { label: "SCHEDULED", sub: "Engineer assigns date", color: "4F46E5" },
    { label: "INSPECTED", sub: "Field check logged", color: "0891B2" },
    { label: "DECIDED", sub: "Approved / Partial / Rejected", color: GREEN },
  ];

  states.forEach((st, idx) => {
    const sx = 0.55 + idx * 2.52;
    s.addShape(pptx.ShapeType.roundRect, {
      x: sx,
      y: 1.65,
      w: 2.22,
      h: 1.1,
      rectRadius: 0.08,
      fill: { color: st.color },
    });
    s.addText(st.label, {
      x: sx,
      y: 1.78,
      w: 2.22,
      h: 0.4,
      align: "center",
      bold: true,
      fontSize: 13,
      color: "FFFFFF",
      fontFace: "Segoe UI",
    });
    s.addText(st.sub, {
      x: sx + 0.08,
      y: 2.22,
      w: 2.06,
      h: 0.4,
      align: "center",
      fontSize: 10,
      color: "F1F5F9",
      fontFace: "Segoe UI",
    });
  });

  addCard(s, 0.55, 3.25, 5.95, 3.45, "Role-Enforced Transitions", [
    "Contractor: Create Draft, Edit Draft, Submit RFI, Resubmit Revision (/R1, /R2).",
    "Engineer: Schedule Inspection, Mark Inspected, Approve, Partial Approve, Reject, Revoke.",
    "Project Manager: Read-only RFIs + Monthly Planning & Analytics.",
    "Admin: Full system configuration, user management, and immutable Audit Logs.",
  ], BLUE);

  addCard(s, 6.8, 3.25, 5.95, 3.45, "Readable Numbering & Revisions", [
    "Root RFI format: PKG-1/GSB/0002 (auto-sequenced per package & layer).",
    "Rejected or partly-approved stretches spawn revisions: PKG-2/DBM/0002/R1, /R2.",
    "Parent-child & root RFI pointers maintain complete multi-revision lineage.",
    "Full chronological RFIStatusHistory timeline shown on RFI Detail screen.",
  ], GREEN);
}

// ---------------------------------------------------------------------------
// Slide 7: Chainage & Layer Dependency Logic
// ---------------------------------------------------------------------------
{
  const s = pptx.addSlide();
  addHeader(s, 7, "Chainage & Layer Dependency Engine", "Half-open interval algebra [start, end) in integer metres — Panel Test 1 verified");

  addCard(s, 0.55, 1.4, 6.0, 2.65, "Interval Algebra Utilities", [
    "parseChainage('10+500') → 10500 m; formatChainage(10500) → '10+500'",
    "mergeIntervals(): Coalesces overlapping & touching approved stretches",
    "findUncoveredGaps(): Computes exact missing intervals across multi-segment coverage",
    "calculateUnionLength(): Sums merged lengths with zero double-counting",
  ], BLUE);

  addCard(s, 6.8, 1.4, 5.95, 2.65, "Submission Gate Rules", [
    "Must stay within package start..end bounds.",
    "Zero overlap with open RFIs (SUBMITTED/SCHEDULED/INSPECTED) on same layer.",
    "Zero overlap with ACTIVE approved segments on same layer.",
    "100% continuous coverage required on immediately preceding layer.",
  ], ORANGE);

  // Visual Panel Test 1 diagram
  s.addShape(pptx.ShapeType.roundRect, {
    x: 0.55,
    y: 4.3,
    w: 12.2,
    h: 2.45,
    rectRadius: 0.08,
    fill: { color: "FFFFFF" },
    line: { color: BORDER, width: 1 },
  });
  s.addText("Panel Test 1 Visual Trace — GSB vs WMM (Ch 10+000 to 11+000)", {
    x: 0.8,
    y: 4.45,
    w: 11.7,
    h: 0.35,
    fontSize: 13,
    bold: true,
    color: NAVY,
    fontFace: "Segoe UI",
  });

  // GSB row
  s.addText("GSB (L3)", { x: 0.8, y: 4.95, w: 1.3, h: 0.4, bold: true, fontSize: 11, color: NAVY });
  s.addShape(pptx.ShapeType.rect, { x: 2.2, y: 4.95, w: 4.8, h: 0.42, fill: { color: GREEN } });
  s.addText("10+000 – 10+500 (Approved)", { x: 2.2, y: 4.95, w: 4.8, h: 0.42, align: "center", color: "FFFFFF", bold: true, fontSize: 10 });
  s.addShape(pptx.ShapeType.rect, { x: 7.0, y: 4.95, w: 2.0, h: 0.42, fill: { color: "CBD5E1" } });
  s.addText("10+500 – 10+700 GAP", { x: 7.0, y: 4.95, w: 2.0, h: 0.42, align: "center", color: NAVY, bold: true, fontSize: 9.5 });
  s.addShape(pptx.ShapeType.rect, { x: 9.0, y: 4.95, w: 3.0, h: 0.42, fill: { color: GREEN } });
  s.addText("10+700 – 11+000 (Approved)", { x: 9.0, y: 4.95, w: 3.0, h: 0.42, align: "center", color: "FFFFFF", bold: true, fontSize: 10 });

  // WMM attempt row
  s.addText("WMM (L4)", { x: 0.8, y: 5.55, w: 1.3, h: 0.4, bold: true, fontSize: 11, color: NAVY });
  s.addShape(pptx.ShapeType.rect, { x: 2.2, y: 5.55, w: 9.8, h: 0.42, fill: { color: RED } });
  s.addText("Attempted WMM 10+000 – 11+000  →  REJECTED (422): 'GSB not approved on 10+500 to 10+700'", {
    x: 2.2,
    y: 5.55,
    w: 9.8,
    h: 0.42,
    align: "center",
    color: "FFFFFF",
    bold: true,
    fontSize: 11,
  });
}

// ---------------------------------------------------------------------------
// Slide 8: Partial Approval & Progress Calculation
// ---------------------------------------------------------------------------
{
  const s = pptx.addSlide();
  addHeader(s, 8, "Partial Approval & Progress Engine", "Atomic transaction splitting, revision generation, and non-double-counted DB progress");

  addCard(s, 0.55, 1.4, 5.95, 2.65, "Panel Test 2 Execution", [
    "Submitted WMM RFI on PKG-1: 10+000 to 10+500 (0.500 km).",
    "While SUBMITTED/SCHEDULED/INSPECTED → Approved progress = 0.000 km.",
    "Partial Approval splits: 10+000–10+300 Approved; 10+300–10+500 Rejected.",
    "Auto-creates PKG-1/WMM/0003/R1 (Draft) for 10+300–10+500.",
    "Resulting WMM actual approved progress = exactly 0.300 km.",
  ], GREEN);

  addCard(s, 6.8, 1.4, 5.95, 2.65, "Strict Progress Calculation Rules", [
    "Derived 100% from database ApprovalSegment rows with status = ACTIVE.",
    "Excludes Draft, Submitted, Scheduled, Inspected, Rejected, & Revoked.",
    "Valid(Layer k) = Active(Layer k) ∩ Valid(Layer k-1) (Variant B safe).",
    "Union length eliminates double-counting and updates remaining km & %.",
  ], BLUE);

  addCard(s, 0.55, 4.3, 12.2, 2.4, "Variant B — Approval Revocation & AT_RISK Flagging", [
    "If a lower-layer test later fails, an authorized Engineer revokes the ApprovalSegment with a mandatory reason.",
    "Historical ApprovalSegment and Inspection records are NEVER deleted — status becomes REVOKED with audit snapshot.",
    "Interval intersection locates all upper-layer RFIs overlapping the revoked stretch and flags them AT_RISK.",
    "Both revoked lower-layer km and affected upper-layer km drop from valid progress while unaffected stretches remain intact.",
  ], ORANGE);
}

// ---------------------------------------------------------------------------
// Slide 9: Concurrency & Audit Trail
// ---------------------------------------------------------------------------
{
  const s = pptx.addSlide();
  addHeader(s, 9, "Concurrency Control & Immutable Audit Trail", "PostgreSQL row-level locking prevents race conditions in multi-engineer environments");

  addCard(s, 0.55, 1.45, 5.95, 5.2, "Panel Test 3 — Simultaneous Approvals", [
    "Both Engineer A & Engineer B open PKG-1/WMM/0001 (INSPECTED, v1).",
    "Both submit approval requests concurrently.",
    "Inside prisma.$transaction, server executes: SELECT ... FROM \"RFI\" WHERE id = $1 FOR UPDATE.",
    "Engineer A acquires lock, validates status & version, inserts ApprovalSegment, increments v1 → v2, commits.",
    "Engineer B wakes up, sees status = APPROVED (v2 ≠ v1), rolls back, and receives HTTP 409 Conflict:",
    "'Conflict: This RFI has already been processed by another engineer. Refresh to see the latest status.'",
  ], RED);

  addCard(s, 6.8, 1.45, 5.95, 5.2, "Immutable Audit & Security Architecture", [
    "Append-only AuditLog table (no PUT/PATCH/DELETE APIs exposed).",
    "Captures userId, userRole, entityType, entityId, action, oldValue, newValue, timestamp.",
    "Audits all RFI lifecycle events, partial approvals, revocations, monthly plans, packages & user edits.",
    "bcrypt password hashing + HMAC-SHA256 HTTP-only session cookies.",
    "Strict RBAC + company scoping blocks cross-contractor API access (HTTP 403).",
  ], NAVY);
}

// ---------------------------------------------------------------------------
// Slide 10: Dashboards & Visualizations
// ---------------------------------------------------------------------------
{
  const s = pptx.addSlide();
  addHeader(s, 10, "Enterprise UI, Strip View & Analytics", "15 functional pages built with Tailwind CSS, Recharts, and real database queries");

  addCard(s, 0.55, 1.4, 3.85, 5.2, "Interactive Chainage Strip", [
    "Proportional horizontal axis across all 6 ordered pavement layers.",
    "Color-coded: Green (Approved), Blue (Under Inspection), Red (Rejected), Orange (At Risk), Grey (Not Started).",
    "Zoom window focus (e.g. 9+500 to 11+500) reveals 200m gaps clearly.",
    "Click any segment to open side drawer with RFIs, dates, and actors.",
  ], GREEN);

  addCard(s, 4.72, 1.4, 3.85, 5.2, "Planned vs Actual Analytics", [
    "PMs enter or CSV-upload monthly planned km per package & layer.",
    "Recharts cumulative S-curves compare Planned vs Actual approved dates.",
    "Monthly output trend bar chart & package-wise completion cards.",
    "Server-computed delayed days & schedule status per layer.",
  ], BLUE);

  addCard(s, 8.9, 1.4, 3.85, 5.2, "Stuck Stretches Monitor", [
    "Section 1: Lower layer approved > 30 days ago with next layer not started.",
    "Section 2: RFIs waiting > 48 hours for inspection scheduling/completion.",
    "Clearly separates idle stretches from overdue inspection SLAs.",
    "Direct drill-down links to RFI dossiers.",
  ], ORANGE);
}

// ---------------------------------------------------------------------------
// Slide 11: Testing & Verification Results
// ---------------------------------------------------------------------------
{
  const s = pptx.addSlide();
  addHeader(s, 11, "Automated Testing & Verification Results", "Vitest unit tests + real PostgreSQL integration suite verifying every critical rule");

  addCard(s, 0.55, 1.4, 5.95, 5.25, "Unit Tests (tests/unit/)", [
    "chainage.test.ts: Parsing, formatting, overlap, gap finding, interval merge, split, subtract, union length, partial-approval partition validation.",
    "state-machine.test.ts: Valid lifecycle transitions, invalid state blocks, strict 4-role RBAC checks.",
    "stuck-stretches.test.ts: 30-day idle upper-layer detection & 48-hour inspection delay SLA checks.",
  ], GREEN);

  addCard(s, 6.8, 1.4, 5.95, 5.25, "Integration Tests (tests/integration/)", [
    "Panel Test 1: WMM 10+000..11+000 rejected with exact gap '10+500 to 10+700' + overlap rejection.",
    "Panel Test 2: Partial approval of WMM 10+000..10+500 yields 0.300 km progress & linked /R1 revision.",
    "Panel Test 3: Promise.allSettled concurrent approvals confirm exactly 1 succeeds and 1 gets ConflictError.",
    "Variant B: GSB revocation flags WMM AT_RISK, preserves history, and recalculates progress.",
    "RBAC HTTP Route Tests: Cookie auth & cross-company isolation verified.",
  ], BLUE);
}

// ---------------------------------------------------------------------------
// Slide 12: Conclusion & Future Improvements
// ---------------------------------------------------------------------------
{
  const s = pptx.addSlide();
  addHeader(s, 12, "Conclusion & Future Roadmap", "Production-ready foundation built for enterprise highway supervision");

  addCard(s, 0.55, 1.45, 5.95, 5.15, "Key Engineering Achievements", [
    "Zero-compromise backend enforcement of chainage & 6-layer construction logic.",
    "ACID-safe partial approval & row-locked concurrent engineer decision handling.",
    "Real-time DB-driven progress, strip visualization, and P vs A analytics.",
    "One-command Docker Compose deployment (docker compose up --build).",
  ], GREEN);

  addCard(s, 6.8, 1.45, 5.95, 5.15, "Future Enhancements", [
    "Multi-carriageway (LHS / RHS / Median) sub-track splitting per layer.",
    "Mobile offline PWA & GPS photo tagging for site engineers during inspections.",
    "Automated lab test report (CBR, Proctor, Core Density) PDF/LIMS attachments.",
    "Email / WhatsApp SLA escalation hooks for >48h overdue RFIs & >30d stretches.",
  ], BLUE);
}

const outPath = path.resolve("docs/Rodic_InfraTrack_Presentation.pptx");
await pptx.writeFile({ fileName: outPath });
console.log("Generated presentation:", outPath);
