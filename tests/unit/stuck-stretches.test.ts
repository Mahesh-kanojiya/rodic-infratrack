import { describe, expect, it } from "vitest";
import { ApprovalSegmentStatus, RFIStatus } from "@prisma/client";
import {
  detectDelayedInspectionRfis,
  detectStuckNextLayerStretches,
} from "@/modules/stuck-stretches/stuck-stretches.service";

describe("Stuck Stretches & Overdue Inspection Detection", () => {
  const now = new Date("2026-12-01T12:00:00Z");

  it("detects stretches where lower layer was approved > 30 days ago and next layer has not started", () => {
    const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);

    const layers = [
      { id: "l2", name: "Subgrade", orderIndex: 2 },
      { id: "l3", name: "GSB", orderIndex: 3 },
    ];
    const packages = [{ id: "p1", code: "PKG-1", name: "Package 1" }];

    const approvalSegments = [
      {
        id: "seg-old",
        packageId: "p1",
        layerId: "l2",
        rfiId: "r1",
        rfiNumber: "PKG-1/SUBGRADE/0001",
        startChainage: 0,
        endChainage: 5000,
        status: ApprovalSegmentStatus.ACTIVE,
        approvedAt: daysAgo(35), // > 30 days
        assignedEngineerName: "Ananya Iyer",
      },
      {
        id: "seg-recent",
        packageId: "p1",
        layerId: "l2",
        rfiId: "r2",
        rfiNumber: "PKG-1/SUBGRADE/0002",
        startChainage: 5000,
        endChainage: 7000,
        status: ApprovalSegmentStatus.ACTIVE,
        approvedAt: daysAgo(15), // <= 30 days, should NOT trigger
        assignedEngineerName: "Ananya Iyer",
      },
    ];

    // Next layer (GSB) started only on 0+000 to 2+000
    const rfis = [
      {
        id: "r3",
        packageId: "p1",
        layerId: "l3",
        status: RFIStatus.SUBMITTED,
        startChainage: 0,
        endChainage: 2000,
      },
    ];

    const stuck = detectStuckNextLayerStretches({
      now,
      layers,
      packages,
      approvalSegments,
      rfis,
    });

    expect(stuck).toHaveLength(1);
    expect(stuck[0].startChainage).toBe(2000);
    expect(stuck[0].endChainage).toBe(5000);
    expect(stuck[0].chainageRange).toBe("2+000 to 5+000");
    expect(stuck[0].waitingDays).toBe(35);
    expect(stuck[0].delayStatus).toBe("STUCK_OVER_30_DAYS");
  });

  it("detects RFIs waiting > 48 hours for inspection", () => {
    const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000);

    const rfis = [
      {
        id: "r-overdue",
        rfiNumber: "PKG-1/WMM/0002",
        packageId: "p1",
        packageCode: "PKG-1",
        packageName: "Package 1",
        layerId: "l4",
        layerName: "WMM",
        startChainage: 1000,
        endChainage: 2000,
        status: RFIStatus.SUBMITTED,
        submittedAt: hoursAgo(60), // > 48h
        scheduledAt: null,
        responsibleEngineer: null,
        contractorName: "Apex Highway",
      },
      {
        id: "r-fresh",
        rfiNumber: "PKG-1/WMM/0003",
        packageId: "p1",
        packageCode: "PKG-1",
        packageName: "Package 1",
        layerId: "l4",
        layerName: "WMM",
        startChainage: 2000,
        endChainage: 3000,
        status: RFIStatus.SCHEDULED,
        submittedAt: hoursAgo(24), // <= 48h
        scheduledAt: hoursAgo(12),
        responsibleEngineer: "Ananya Iyer",
        contractorName: "Apex Highway",
      },
      {
        id: "r-done",
        rfiNumber: "PKG-1/WMM/0004",
        packageId: "p1",
        packageCode: "PKG-1",
        packageName: "Package 1",
        layerId: "l4",
        layerName: "WMM",
        startChainage: 3000,
        endChainage: 4000,
        status: RFIStatus.APPROVED,
        submittedAt: hoursAgo(120),
        scheduledAt: hoursAgo(100),
        responsibleEngineer: "Ananya Iyer",
        contractorName: "Apex Highway",
      },
    ];

    const delayed = detectDelayedInspectionRfis({ now, rfis });
    expect(delayed).toHaveLength(1);
    expect(delayed[0].rfiNumber).toBe("PKG-1/WMM/0002");
    expect(delayed[0].waitingHours).toBe(60);
    expect(delayed[0].delayStatus).toBe("INSPECTION_OVERDUE_48H");
  });
});
