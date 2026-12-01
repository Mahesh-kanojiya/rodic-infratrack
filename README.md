# Rodic InfraTrack — Road Construction RFI & Progress Management System

**Rodic InfraTrack** is a production-quality, enterprise full-stack web application engineered for highway and corridor construction projects. It enforces strict chainage-based quality gates, six-layer pavement dependency rules, atomic partial approvals with corrective revisions, concurrency-safe engineer sign-offs, Variant B approval revocation, stuck-stretch detection, and planned-versus-actual progress analytics.

---

## Key Features

- **Role-Based Access Control (4 Personas)**: `ADMIN`, `CONTRACTOR`, `ENGINEER`, and `PROJECT_MANAGER`, enforced server-side on every REST endpoint and data query (contractors are isolated strictly to their own company's RFIs and assigned packages).
- **Integer-Metre Chainage Engine**: Converts road chainages (`10+500` ⇄ `10500` m) with zero floating-point drift, supporting overlap detection, gap finding, interval merging, splitting, and non-double-counted union length calculation.
- **Six-Layer Dependency Engine**: Enforces sequential approval from bottom to top:
  `1. Embankment → 2. Subgrade → 3. GSB → 4. WMM → 5. DBM → 6. BC`.
  An upper layer cannot be submitted unless the immediately preceding layer has 100% continuous `ACTIVE` approved coverage over the entire requested stretch.
- **Server-Side RFI State Machine**: `DRAFT → SUBMITTED → SCHEDULED → INSPECTED → APPROVED | REJECTED | PARTLY_APPROVED`, with readable numbering (`PKG-1/GSB/0002`) and linked corrective revisions (`PKG-2/DBM/0002/R1`).
- **Atomic Partial Approval Engine**: Engineers can split an inspected RFI into approved and rejected segments in one PostgreSQL transaction—updating progress only for approved portions while generating linked `/R1` revision RFIs for rejected portions.
- **Concurrent Engineer Sign-Off Protection**: Uses PostgreSQL `SELECT ... FOR UPDATE` row-level locking and optimistic `version` checks inside transactions so simultaneous approvals never double-approve or duplicate audit logs.
- **Variant B — Approval Revocation**: Authorized engineers can revoke a previously approved segment with a mandatory reason; historical records are preserved, intersecting upper-layer RFIs are flagged `AT_RISK`, and current valid progress is recalculated automatically while keeping unaffected stretches intact.
- **Interactive Chainage Strip View**: Proportional database-generated 6-layer visualization (`Approved`, `Under Inspection`, `Rejected`, `At Risk`, `Not Started`) with zoom controls and click-to-inspect segment detail drawer.
- **Planned vs Actual & Stuck-Stretch Monitoring**: Monthly baseline target entry/CSV upload, Recharts cumulative S-curves & delay metrics, plus automatic server-side detection of >30-day stalled upper-layer stretches and >48-hour overdue RFI inspections.
- **Immutable Audit Trail & Persistent Notifications**: Append-only `AuditLog` capturing old/new JSON snapshots and role-targeted `Notification` alerts.

---

## Technology Stack & Rationale

| Layer | Technology | Why Chosen |
|---|---|---|
| Frontend | **Next.js 15 (App Router), React 19, TypeScript** | Unified full-stack routing, server-rendered initial redirects, strict end-to-end type safety, and standalone production builds. |
| Styling & UI | **Tailwind CSS, Radix Primitives (shadcn pattern), Lucide React** | Rapid, consistent enterprise industrial UI with accessible modals/inputs and crisp iconography. |
| Charts | **Recharts** | Composable React SVG charts for cumulative Planned vs Actual S-curves and layer progress bars. |
| Backend | **Next.js Route Handlers (REST), Zod** | Modular monolith API layer with runtime schema validation before any service/database execution. |
| Database & ORM | **PostgreSQL + Prisma ORM** | ACID transactions, `SELECT ... FOR UPDATE` row locking, strict foreign keys, unique constraints, and typed queries. |
| Auth & Security | **bcryptjs + HMAC-SHA256 Signed HTTP-Only Cookies** | Industry-standard password salting/hashing and tamper-evident stateless session tokens unreachable from client JavaScript. |
| Testing | **Vitest** | Fast TypeScript-native test runner for both pure domain unit tests and real PostgreSQL integration tests. |
| Infrastructure | **Docker & Docker Compose** | Reproducible single-command startup (`docker compose up --build`) with automated healthcheck, migration, and seed. |

---

## Modular Monolith Architecture

Domain business logic is strictly decoupled from Next.js API Route Handlers and React UI components inside `src/modules/`:

```text
src/
├── app/                      # Next.js App Router pages & REST API route handlers
│   ├── api/                  # Zod-validated REST endpoints calling services
│   ├── dashboard/            # Executive KPIs & overview
│   ├── rfis/                 # RFI Register, Create RFI, RFI Details, Partial Approval
│   ├── inspections/          # Engineer inspection workflow workspace
│   ├── partial-approval/     # Dedicated Partial Approval index workspace
│   ├── strip-view/           # Interactive 6-layer proportional Chainage Strip View
│   ├── analytics/            # Planned vs Actual Recharts S-curves & delay metrics
│   ├── planning/             # Monthly planned km entry & CSV bulk upload
│   ├── stuck-stretches/      # >30-day stalled stretches & >48-hour overdue RFIs
│   ├── packages/             # Road packages & ordered construction layers
│   ├── audit-logs/           # Immutable audit trail viewer (Admin)
│   ├── users/                # User & RBAC management (Admin)
│   └── notifications/        # Persistent notification inbox
├── components/               # Reusable UI primitives, AppShell, AuthContext, Toast
├── lib/                      # Prisma singleton, centralized AppError handler, utilities
└── modules/                  # Pure domain & service engines
    ├── auth/                 # Password hashing, signed HTTP-only cookies, RBAC guards
    ├── chainage/             # Integer-metre parser, formatter, interval algebra
    ├── layers/               # Layer dependency & overlap validation engine
    ├── rfi/                  # State machine, numbering, CRUD, revision lineage
    ├── inspections/          # Locking, scheduling, full/partial approval, Variant B revoke
    ├── progress/             # Union-length DB progress & proportional strip builder
    ├── planning/             # Monthly plan upsert & cumulative Planned vs Actual
    ├── stuck-stretches/      # >30d idle stretch & >48h overdue inspection detectors
    ├── audit/                # Append-only AuditLog writer & filtered query service
    ├── notifications/        # Persistent DB notification dispatcher
    ├── packages/             # Package, assignments & layer sequence management
    ├── users/                # User CRUD & role administration
    └── seed/                 # Idempotent demo & Rodic panel test dataset seeder
```

---

## Database Schema & Relationships

Defined in [prisma/schema.prisma](file:///prisma/schema.prisma):

- **`Company`**: Contractor organizations (`APEX-INFRA`, `BHARAT-CIVIL`).
- **`User`**: Authenticated accounts with `role` (`ADMIN`, `CONTRACTOR`, `ENGINEER`, `PROJECT_MANAGER`), `passwordHash`, `isActive`, and optional `companyId`.
- **`Package`**: Road corridor stretches (`startChainage`, `endChainage` in integer metres; default 20 km).
- **`PackageAssignment`**: Links packages to Contractor `Company` records (`companyId`) and staff `User` records (`userId` for Engineers/PMs).
- **`ConstructionLayer`**: Ordered 1..6 (`EMBANKMENT`, `SUBGRADE`, `GSB`, `WMM`, `DBM`, `BC`).
- **`RFI`**: Core inspection entity with `rfiNumber`, `sequenceNumber`, `revisionNumber`, self-relations (`parentRfiId`, `rootRfiId`), `startChainage`, `endChainage`, `status`, `isAtRisk`, `atRiskReason`, and optimistic `version` counter.
- **`RFIRevision`**: Explicit revision audit mapping (`originalRfiId`, `parentRfiId`, `revisedRfiId`, rejected chainage bounds, reason).
- **`RFIStatusHistory`**: Chronological transition log for every RFI.
- **`Inspection`**: Scheduled date, actual inspection timestamp, outcome (`PENDING`, `PASSED`, `FAILED`, `PARTIAL`), and field notes.
- **`ApprovalSegment`**: Denormalized `(packageId, layerId, startChainage, endChainage)` with `status` (`ACTIVE` | `REVOKED`), `approvedAt`, `revokedAt`, `revocationReason`.
- **`RejectionSegment`**: Recorded rejected stretch `(startChainage, endChainage)` with mandatory `reason`.
- **`MonthlyProgressPlan`**: Unique `(packageId, layerId, month)` storing `plannedKm` (`Decimal(10,3)`).
- **`AuditLog`**: Append-only ledger (`userId`, `userRole`, `entityType`, `entityId`, `action`, `oldValue`, `newValue`, `createdAt`).
- **`Notification`**: Persistent user alerts linked to `entityType`/`entityId`.

---

## One-Command Docker Startup (Recommended)

Ensure Docker Desktop / Docker Engine is running, then execute:

```bash
docker compose up --build
```

This single command automatically:
1. Starts PostgreSQL 16 and waits until `pg_isready` passes its healthcheck.
2. Builds the Next.js standalone production image (`Dockerfile`).
3. Applies Prisma migrations (`npx prisma migrate deploy`).
4. Seeds the demo dataset idempotently (`npx tsx prisma/seed.ts`).
5. Launches the web application at **http://localhost:3000**.

To tear down and reset the Docker database volume completely:

```bash
docker compose down -v && docker compose up --build
```

---

## Local Development Setup (Without Docker)

1. **Prerequisites**: Node.js 20+, PostgreSQL 15+.
2. **Install dependencies**:
   ```bash
   npm install
   ```
3. **Configure environment** (copy `.env.example` to `.env` and set your PostgreSQL credentials):
   ```env
   DATABASE_URL="postgresql://rodic:rodic_pass@localhost:5432/rodic_infratrack?schema=public"
   TEST_DATABASE_URL="postgresql://rodic:rodic_pass@localhost:5432/rodic_infratrack_test?schema=public"
   SESSION_SECRET="change-me-to-a-32-plus-char-random-secret"
   NODE_ENV="development"
   ```
4. **Run migrations & seed**:
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   npm run db:seed
   ```
5. **Start dev server**:
   ```bash
   npm run dev
   ```
   Open **http://localhost:3000**.

---

## Demo Login Credentials

All demo accounts share password **`Rodic@2026`**:

| Role | Email | Password | Scope & Purpose |
|---|---|---|---|
| **Admin** | `admin@rodic.com` | `Rodic@2026` | Full access: users, packages, layer sequence, audit logs, demo reset |
| **Contractor (Apex)** | `contractor@rodic.com` | `Rodic@2026` | Assigned `PKG-1` & `PKG-3` — used for Rodic Panel Tests 1 & 2 |
| **Contractor (Bharat)** | `contractor2@rodic.com` | `Rodic@2026` | Assigned `PKG-2` — isolated from `PKG-1` / `PKG-3` |
| **Engineer 1** | `engineer1@rodic.com` | `Rodic@2026` | Assigned `PKG-1` & `PKG-2` — primary inspector & approver |
| **Engineer 2** | `engineer2@rodic.com` | `Rodic@2026` | Assigned `PKG-1`, `PKG-2`, `PKG-3` — secondary engineer for Test 3 concurrency |
| **Project Manager** | `pm@rodic.com` | `Rodic@2026` | Assigned all packages — monthly planning, P vs A analytics, stuck stretches |

Admins can reset the database to the pristine panel demo state anytime via the **Reset Demo** button in the top bar (`POST /api/demo/reset`) or via `npm run db:reset-demo`.

---

## Core Business Rules & Engines

### 1. Chainage & Layer Dependency Engine
- Chainage strings (`"10+500"`) are parsed to integer metres (`10500`) using half-open intervals `[start, end)` so adjacent stretches (`[10000, 10500]` and `[10500, 11000]`) touch cleanly without false overlap.
- On RFI submission:
  1. Validates `pkg.startChainage <= start < end <= pkg.endChainage`.
  2. Rejects any overlap with open RFIs (`SUBMITTED`, `SCHEDULED`, `INSPECTED`) or `ACTIVE` approved segments on the same `(packageId, layerId)`.
  3. Fetches all `ACTIVE` `ApprovalSegment` rows for the immediately preceding layer (`orderIndex - 1`), merges touching/overlapping intervals, and runs `findUncoveredGaps(requested, prevApproved)`.
  4. If `GSB` is approved on `10+000..10+500` and `10+700..11+000`, submitting `WMM` `10+000..11+000` returns HTTP `422`:
     `"GSB not approved on 10+500 to 10+700"`.

### 2. Partial Approval & Revision Workflow
- Engineers split an `INSPECTED` RFI into disjoint `approvedSegments` and `rejectedSegments` that completely partition `[rfi.startChainage, rfi.endChainage]`.
- Inside one `prisma.$transaction`:
  - Updates RFI status to `PARTLY_APPROVED`.
  - Records `ACTIVE` `ApprovalSegment` rows (only these count toward progress).
  - Records `RejectionSegment` rows with mandatory reasons.
  - Auto-creates a linked `DRAFT` revision RFI (`PKG-1/WMM/0003/R1`) covering each rejected segment, linked via `parentRfiId`, `rootRfiId`, and `RFIRevision`.

### 3. Progress Calculation Engine
- Actual km is computed exclusively from database `ApprovalSegment` records with `status = ACTIVE` and non-at-risk parent RFIs, intersected with valid coverage of the preceding layer (`Valid(L_k) = Active(L_k) ∩ Valid(L_{k-1})`).
- Uses `calculateUnionLength(intervals) / 1000` so overlapping segments can never be double-counted.
- Never counts `DRAFT`, `SUBMITTED`, `SCHEDULED`, `INSPECTED`, `REJECTED`, or `REVOKED` segments.

### 4. Concurrent Engineer Actions
- Every engineer transition (`schedule`, `inspect`, `approve`, `partial-approve`, `reject`) executes `SELECT ... FROM "RFI" WHERE id = $1 FOR UPDATE` inside `prisma.$transaction` and validates both `version` and `status`.
- If Engineer A and Engineer B submit simultaneously, Engineer A commits and increments `version`; Engineer B wakes up from the PostgreSQL row lock, detects the version/status mismatch, rolls back cleanly, and receives HTTP `409 Conflict`:
  `"Conflict: This RFI has already been processed by another engineer. Refresh to see the latest status."`

### 5. Variant B — Approval Revocation (Documented Assumption)
- When a lower-layer `ApprovalSegment` fails subsequent testing (e.g., lab CBR/gradation failure), an Engineer or Admin revokes that segment with a mandatory reason (`POST /api/approvals/:id/revoke`).
- **Assumption & Implementation Behavior**:
  - Historical `ApprovalSegment` and `Inspection` records are **never deleted**; the segment transitions to `REVOKED` with timestamp, actor, and reason.
  - Intersecting upper-layer RFIs are identified via interval intersection and flagged `isAtRisk = true` (`AT_RISK` badge + orange strip segment).
  - Progress calculation intersects each layer with its preceding layer's valid coverage, so both the revoked lower-layer stretch and dependent upper-layer stretches over that chainage immediately stop counting toward valid approved km, while unaffected chainages remain 100% intact.

---

## REST API Reference

All endpoints require an authenticated HTTP-only session cookie except `/api/health` and `/api/auth/login`.

| Method | Endpoint | Allowed Roles | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Service & PostgreSQL health check |
| `POST` | `/api/auth/login` | Public | Authenticate and set HTTP-only session cookie |
| `POST` | `/api/auth/logout` | Authenticated | Clear session cookie & audit logout |
| `GET` | `/api/auth/me` | Authenticated | Current session user profile |
| `GET/POST` | `/api/users` | Admin | List or create users |
| `PATCH` | `/api/users/:id` | Admin | Edit user role, company, active state |
| `GET` | `/api/companies` | Authenticated | List contractor companies |
| `GET` | `/api/packages` | All (scoped) | List accessible packages |
| `POST` | `/api/packages` | Admin | Create road package |
| `GET/PATCH` | `/api/packages/:id` | Scoped / Admin | View or update package |
| `POST` | `/api/packages/:id/assignments` | Admin | Assign company or staff to package |
| `GET/PUT` | `/api/layers` | All / Admin | List or reorder construction layers |
| `GET/POST` | `/api/rfis` | Scoped / Contractor, Admin | List RFIs or create Draft/Submitted RFI |
| `GET/PATCH` | `/api/rfis/:id` | Scoped / Owner | Full RFI dossier or edit Draft |
| `POST` | `/api/rfis/:id/submit` | Contractor, Admin | Submit Draft (runs layer dependency checks) |
| `POST` | `/api/rfis/:id/schedule` | Engineer, Admin | Schedule inspection (row-locked) |
| `POST` | `/api/rfis/:id/inspect` | Engineer, Admin | Mark inspection completed (row-locked) |
| `POST` | `/api/rfis/:id/approve` | Engineer, Admin | Full approval (row-locked + version checked) |
| `POST` | `/api/rfis/:id/partial-approve` | Engineer, Admin | Atomic partial approval + revision creation |
| `POST` | `/api/rfis/:id/reject` | Engineer, Admin | Full rejection with mandatory reason |
| `POST` | `/api/rfis/:id/revise` | Contractor, Admin | Create & submit corrective revision |
| `POST` | `/api/approvals/:id/revoke` | Engineer, Admin | Variant B revocation + flag upper layers `AT_RISK` |
| `GET` | `/api/progress` | Scoped | Real-time DB progress per package & layer |
| `GET` | `/api/strip-view?packageId=...` | Scoped | Proportional 6-layer chainage strip segments |
| `GET/POST` | `/api/planning` | Scoped / PM, Admin | Planned vs Actual analytics & monthly plan upsert |
| `GET` | `/api/stuck-stretches` | Scoped | >30d stuck stretches & >48h overdue RFIs |
| `GET` | `/api/audit-logs` | Admin | Filtered immutable audit trail |
| `GET/PATCH` | `/api/notifications` | Authenticated | Fetch notifications or mark all read |
| `POST` | `/api/notifications/:id/read` | Authenticated | Mark single notification read |
| `POST` | `/api/demo/reset` | Admin | Restore pristine Rodic demo dataset |

---

## Automated Testing

Run unit tests (chainage engine, state machine, stuck-stretch detectors):
```bash
npm run test:unit
```

Run integration tests (requires PostgreSQL pointed to by `DATABASE_URL` in `.env` — runs full panel tests, partial approval, concurrency race test, Variant B revocation, and RBAC HTTP route tests):
```bash
npm run test:integration
```

Run full test suite:
```bash
npm test
```

---

## Assumptions & Limitations

1. **Single-Carriageway Interval Algebra**: Chainage intervals `[start, end)` represent longitudinal highway progress per package and layer. Multi-lane / LHS-RHS sub-tracks are captured as descriptive `workLocation` metadata rather than splitting a single layer into parallel sub-tracks; overlapping RFIs on the same package & layer are disallowed by specification.
2. **Variant B Recovery**: When a lower-layer approval is revoked (`REVOKED`), the contractor submits a new corrective RFI on the lower layer; affected upper-layer progress remains excluded until the lower layer is re-approved and upper-layer `isAtRisk` status is cleared/re-inspected.
3. **Local Docker Cookie Flag**: `docker-compose.yml` sets `ALLOW_INSECURE_COOKIE="true"` so `http://localhost:3000` works seamlessly in all browsers without TLS; behind HTTPS in cloud production, set `ALLOW_INSECURE_COOKIE="false"`.
