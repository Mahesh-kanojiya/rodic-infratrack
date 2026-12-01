import { RFIStatus, UserRole } from "@prisma/client";
import { ForbiddenError, ValidationError } from "@/lib/errors";

export type RFIAction =
  | "SAVE_DRAFT"
  | "SUBMIT"
  | "SCHEDULE"
  | "MARK_INSPECTED"
  | "APPROVE"
  | "PARTIAL_APPROVE"
  | "REJECT"
  | "RESUBMIT_REVISION";

interface TransitionRule {
  from: RFIStatus[];
  to: RFIStatus;
  allowedRoles: UserRole[];
  description: string;
}

export const RFI_TRANSITIONS: Record<RFIAction, TransitionRule> = {
  SAVE_DRAFT: {
    from: [RFIStatus.DRAFT],
    to: RFIStatus.DRAFT,
    allowedRoles: [UserRole.CONTRACTOR, UserRole.ADMIN],
    description: "Update draft RFI details",
  },
  SUBMIT: {
    from: [RFIStatus.DRAFT],
    to: RFIStatus.SUBMITTED,
    allowedRoles: [UserRole.CONTRACTOR, UserRole.ADMIN],
    description: "Submit draft RFI for inspection",
  },
  SCHEDULE: {
    from: [RFIStatus.SUBMITTED],
    to: RFIStatus.SCHEDULED,
    allowedRoles: [UserRole.ENGINEER, UserRole.ADMIN],
    description: "Schedule inspection date and assign inspector",
  },
  MARK_INSPECTED: {
    from: [RFIStatus.SCHEDULED],
    to: RFIStatus.INSPECTED,
    allowedRoles: [UserRole.ENGINEER, UserRole.ADMIN],
    description: "Record field inspection completion",
  },
  APPROVE: {
    from: [RFIStatus.INSPECTED],
    to: RFIStatus.APPROVED,
    allowedRoles: [UserRole.ENGINEER, UserRole.ADMIN],
    description: "Approve full RFI chainage range",
  },
  PARTIAL_APPROVE: {
    from: [RFIStatus.INSPECTED],
    to: RFIStatus.PARTLY_APPROVED,
    allowedRoles: [UserRole.ENGINEER, UserRole.ADMIN],
    description: "Partially approve and reject segments of RFI",
  },
  REJECT: {
    from: [RFIStatus.INSPECTED],
    to: RFIStatus.REJECTED,
    allowedRoles: [UserRole.ENGINEER, UserRole.ADMIN],
    description: "Reject full RFI chainage range",
  },
  RESUBMIT_REVISION: {
    from: [RFIStatus.REJECTED, RFIStatus.PARTLY_APPROVED],
    to: RFIStatus.SUBMITTED,
    allowedRoles: [UserRole.CONTRACTOR, UserRole.ADMIN],
    description: "Create and submit a corrective revision RFI",
  },
};

export const TERMINAL_RFI_STATUSES: RFIStatus[] = [
  RFIStatus.APPROVED,
  RFIStatus.REJECTED,
  RFIStatus.PARTLY_APPROVED,
];

export const OPEN_RFI_STATUSES: RFIStatus[] = [
  RFIStatus.SUBMITTED,
  RFIStatus.SCHEDULED,
  RFIStatus.INSPECTED,
];

/**
 * Validates that an RFI transition is allowed for the given current status and user role.
 * Throws ForbiddenError or ValidationError if not permitted.
 */
export function assertValidRFITransition(
  currentStatus: RFIStatus,
  action: RFIAction,
  actorRole: UserRole
): RFIStatus {
  const rule = RFI_TRANSITIONS[action];
  if (!rule) {
    throw new ValidationError(`Unknown RFI transition action: ${action}`);
  }

  if (!rule.allowedRoles.includes(actorRole)) {
    throw new ForbiddenError(
      `Role ${actorRole} is not authorized to perform action ${action} (${rule.description}).`
    );
  }

  if (!rule.from.includes(currentStatus)) {
    throw new ValidationError(
      `Invalid state transition: cannot perform ${action} when RFI status is ${currentStatus}. Allowed source status(es): ${rule.from.join(", ")}.`
    );
  }

  return rule.to;
}

export function canTransition(
  currentStatus: RFIStatus,
  action: RFIAction,
  actorRole: UserRole
): boolean {
  const rule = RFI_TRANSITIONS[action];
  if (!rule) return false;
  return rule.allowedRoles.includes(actorRole) && rule.from.includes(currentStatus);
}
