import { describe, expect, it } from "vitest";
import { RFIStatus, UserRole } from "@prisma/client";
import { assertValidRFITransition, canTransition } from "@/modules/rfi/state-machine";
import { ForbiddenError, ValidationError } from "@/lib/errors";

describe("RFI Server-Side State Machine & RBAC", () => {
  it("permits valid lifecycle transitions for authorized roles", () => {
    expect(
      assertValidRFITransition(RFIStatus.DRAFT, "SUBMIT", UserRole.CONTRACTOR)
    ).toBe(RFIStatus.SUBMITTED);

    expect(
      assertValidRFITransition(RFIStatus.SUBMITTED, "SCHEDULE", UserRole.ENGINEER)
    ).toBe(RFIStatus.SCHEDULED);

    expect(
      assertValidRFITransition(RFIStatus.SCHEDULED, "MARK_INSPECTED", UserRole.ENGINEER)
    ).toBe(RFIStatus.INSPECTED);

    expect(
      assertValidRFITransition(RFIStatus.INSPECTED, "APPROVE", UserRole.ENGINEER)
    ).toBe(RFIStatus.APPROVED);

    expect(
      assertValidRFITransition(RFIStatus.INSPECTED, "PARTIAL_APPROVE", UserRole.ENGINEER)
    ).toBe(RFIStatus.PARTLY_APPROVED);

    expect(
      assertValidRFITransition(RFIStatus.INSPECTED, "REJECT", UserRole.ENGINEER)
    ).toBe(RFIStatus.REJECTED);

    expect(
      assertValidRFITransition(RFIStatus.REJECTED, "RESUBMIT_REVISION", UserRole.CONTRACTOR)
    ).toBe(RFIStatus.SUBMITTED);
  });

  it("rejects invalid state transitions", () => {
    expect(() =>
      assertValidRFITransition(RFIStatus.DRAFT, "APPROVE", UserRole.ENGINEER)
    ).toThrow(ValidationError);

    expect(() =>
      assertValidRFITransition(RFIStatus.SUBMITTED, "APPROVE", UserRole.ENGINEER)
    ).toThrow(ValidationError);

    expect(() =>
      assertValidRFITransition(RFIStatus.APPROVED, "REJECT", UserRole.ENGINEER)
    ).toThrow(ValidationError);
  });

  it("enforces role restrictions on every action", () => {
    expect(() =>
      assertValidRFITransition(RFIStatus.INSPECTED, "APPROVE", UserRole.CONTRACTOR)
    ).toThrow(ForbiddenError);

    expect(() =>
      assertValidRFITransition(RFIStatus.DRAFT, "SUBMIT", UserRole.ENGINEER)
    ).toThrow(ForbiddenError);

    expect(() =>
      assertValidRFITransition(RFIStatus.SUBMITTED, "SCHEDULE", UserRole.PROJECT_MANAGER)
    ).toThrow(ForbiddenError);

    expect(canTransition(RFIStatus.INSPECTED, "APPROVE", UserRole.ADMIN)).toBe(true);
    expect(canTransition(RFIStatus.INSPECTED, "APPROVE", UserRole.PROJECT_MANAGER)).toBe(false);
  });
});
