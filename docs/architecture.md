# Architecture & Design Documentation — Rodic InfraTrack

This document illustrates the system architecture, database entity relationships, RFI workflow state machine, and critical execution flows implemented in **Rodic InfraTrack**.

---

## 1. System Architecture Diagram

```mermaid
flowchart TB
    Browser["Web Browser (React 19 / Next.js App Router UI)"]
    API["Next.js Route Handlers (/api/*) + Zod Validation"]
    Auth["Auth & RBAC Guard (HTTP-Only Signed Cookie + Package/Company Scope)"]
    
    subgraph Domain["Modular Monolith Domain Services (src/modules/)"]
        RFI["RFI & State Machine Service"]
        Chainage["Chainage Interval Engine (Integer Metres)"]
        Layer["Layer Dependency Engine (6 Ordered Layers)"]
        Insp["Inspection, Partial Approval & Concurrency Lock"]
        Prog["Progress & Strip View Engine"]
        Plan["Monthly Planning & P vs A Analytics"]
        Stuck["Stuck Stretches (>30d / >48h) Detector"]
        Audit["Immutable Audit Trail & Notifications"]
    end

    PG[("PostgreSQL 16 + Prisma ORM\n(ACID Transactions + FOR UPDATE Locks)")]

    Browser -->|"HTTPS / JSON + Cookie"| API
    API --> Auth
    Auth --> Domain
    RFI --> Chainage
    RFI --> Layer
    Insp --> Chainage
    Insp --> Layer
    Prog --> Chainage
    Plan --> Chainage
    Stuck --> Chainage
    Domain --> Audit
    Domain --> PG
```

---

## 2. Database Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    Company ||--o{ User : employs
    Company ||--o{ PackageAssignment : assigned_to
    Company ||--o{ RFI : owns

    Package ||--o{ PackageAssignment : has
    Package ||--o{ RFI : contains
    Package ||--o{ ApprovalSegment : tracks
    Package ||--o{ RejectionSegment : tracks
    Package ||--o{ MonthlyProgressPlan : schedules

    User ||--o{ PackageAssignment : assigned_to
    User ||--o{ RFI : creates_or_inspects
    User ||--o{ AuditLog : triggers
    User ||--o{ Notification : receives

    ConstructionLayer ||--o{ RFI : categorizes
    ConstructionLayer ||--o{ ApprovalSegment : measures
    ConstructionLayer ||--o{ MonthlyProgressPlan : plans

    RFI ||--o{ RFI : "parent/root revisions"
    RFI ||--o{ RFIRevision : lineage
    RFI ||--o{ RFIStatusHistory : logs
    RFI ||--o{ Inspection : undergoes
    RFI ||--o{ ApprovalSegment : yields
    RFI ||--o{ RejectionSegment : yields

    Inspection ||--o{ ApprovalSegment : produces
    Inspection ||--o{ RejectionSegment : produces
```

---

## 3. RFI State Machine Diagram

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Contractor saves draft
    DRAFT --> SUBMITTED: Contractor submits (Layer & Overlap Checks)
    SUBMITTED --> SCHEDULED: Engineer schedules inspection
    SCHEDULED --> INSPECTED: Engineer marks field inspection done
    INSPECTED --> APPROVED: Engineer approves full stretch
    INSPECTED --> PARTLY_APPROVED: Engineer splits approved + rejected segments
    INSPECTED --> REJECTED: Engineer rejects full stretch
    PARTLY_APPROVED --> SUBMITTED: Auto-created /R1 draft submitted after rework
    REJECTED --> SUBMITTED: Contractor creates & submits /R1 revision
    APPROVED --> [*]
```

---

## 4. Chainage & Layer Dependency Validation Flow

```mermaid
flowchart TD
    Start["Submit RFI (packageId, layerId, start, end)"] --> Parse["Parse Chainage to Integer Metres"]
    Parse --> Bounds{"Within Package\nStart..End Bounds?"}
    Bounds -- No --> ErrBounds["422 Validation Error:\nOut of package bounds"]
    Bounds -- Yes --> OverlapOpen{"Overlaps Open RFI\non Same Package & Layer?"}
    OverlapOpen -- Yes --> ErrOpen["409 Conflict:\nOverlaps open RFI"]
    OverlapOpen -- No --> OverlapApp{"Overlaps ACTIVE\nApproval on Same Layer?"}
    OverlapApp -- Yes --> ErrApp["409 Conflict:\nAlready approved"]
    OverlapApp -- No --> IsBase{"Is Base Layer\n(orderIndex = 1)?"}
    IsBase -- Yes --> Allow["Allow Submission"]
    IsBase -- No --> FetchPrev["Fetch ACTIVE ApprovalSegments\nof Immediately Preceding Layer"]
    FetchPrev --> Gaps["findUncoveredGaps(requested, mergedPrev)"]
    Gaps --> HasGap{"gaps.length > 0?"}
    HasGap -- Yes --> ErrGap["422 Validation Error:\n'<PrevLayer> not approved on <gap>'"]
    HasGap -- No --> Allow
```

---

## 5. Partial Approval Transaction Flow

```mermaid
sequenceDiagram
    actor Eng as Engineer
    participant API as POST /api/rfis/:id/partial-approve
    participant Svc as Partial Approval Engine
    participant DB as PostgreSQL (TX)

    Eng->>API: approvedSegments[], rejectedSegments[] + expectedVersion
    API->>Svc: Validate Zod payload & chainage metres
    Svc->>DB: BEGIN TRANSACTION
    Svc->>DB: SELECT ... FROM RFI WHERE id = $1 FOR UPDATE
    Svc->>Svc: Check status == INSPECTED & version == expectedVersion
    Svc->>Svc: validatePartialApprovalRanges (no overlaps, no gaps, inside parent)
    Svc->>DB: UPDATE RFI status = PARTLY_APPROVED, version + 1
    Svc->>DB: INSERT ApprovalSegment(s) [status=ACTIVE]
    Svc->>DB: INSERT RejectionSegment(s) [reason]
    Svc->>DB: INSERT Revision RFI (.../R1, status=DRAFT) + RFIRevision link
    Svc->>DB: INSERT RFIStatusHistory + AuditLog + Contractor Notification
    Svc->>DB: COMMIT
    API-->>Eng: 200 OK (rfi, approvedSegments, rejectedSegments, createdRevisions)
```

---

## 6. Concurrent Engineer Approval Flow

```mermaid
sequenceDiagram
    actor E1 as Engineer A (Session 1)
    actor E2 as Engineer B (Session 2)
    participant DB as PostgreSQL Row Lock (FOR UPDATE)

    Note over E1,E2: Both open PKG-1/WMM/0001 (status=INSPECTED, version=3)
    par Simultaneous Approve Requests
        E1->>DB: BEGIN TX -> SELECT ... FOR UPDATE (Acquires Lock)
        E2->>DB: BEGIN TX -> SELECT ... FOR UPDATE (Blocks waiting for E1)
    end
    E1->>DB: Verify status=INSPECTED & version=3 -> OK
    E1->>DB: INSERT ApprovalSegment + UPDATE RFI (APPROVED, v=4) + AuditLog
    E1->>DB: COMMIT (Releases Row Lock)
    E2->>DB: Lock Acquired -> Reads committed row (APPROVED, v=4)
    E2->>E2: Version/Status mismatch detected!
    E2->>DB: ROLLBACK
    DB-->>E1: 200 OK (Approved)
    DB-->>E2: 409 Conflict: "This RFI has already been processed by another engineer."
```
