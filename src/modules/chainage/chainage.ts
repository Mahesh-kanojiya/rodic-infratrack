import { ValidationError } from "@/lib/errors";

export interface ChainageInterval {
  start: number; // integer metres (inclusive)
  end: number;   // integer metres (exclusive)
}

const CHAINAGE_REGEX = /^\s*(\d+)\+(\d{3})\s*$/;

/**
 * Parses a chainage string like "10+500" or numeric integer metres into integer metres.
 * Example: "0+000" -> 0, "10+500" -> 10500, "14+600" -> 14600
 */
export function parseChainage(input: string | number): number {
  if (typeof input === "number") {
    if (!Number.isInteger(input) || input < 0) {
      throw new ValidationError(
        `Invalid numeric chainage: ${input}. Chainage must be a non-negative integer in metres.`
      );
    }
    return input;
  }

  if (typeof input !== "string") {
    throw new ValidationError("Chainage must be a string (e.g. 10+500) or integer metres.");
  }

  const trimmed = input.trim();
  if (/^\d+$/.test(trimmed)) {
    const val = Number(trimmed);
    if (!Number.isSafeInteger(val) || val < 0) {
      throw new ValidationError(`Invalid chainage value: "${input}"`);
    }
    return val;
  }

  const match = CHAINAGE_REGEX.exec(trimmed);
  if (!match) {
    throw new ValidationError(
      `Invalid chainage format "${input}". Expected format "KM+MMM" (e.g. 10+500).`
    );
  }

  const km = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isSafeInteger(km) || !Number.isSafeInteger(m) || m < 0 || m >= 1000) {
    throw new ValidationError(
      `Invalid chainage "${input}". Metre component must be between 000 and 999.`
    );
  }

  return km * 1000 + m;
}

/**
 * Formats integer metres into standard road chainage notation "KM+MMM".
 * Example: 0 -> "0+000", 10500 -> "10+500", 50 -> "0+050"
 */
export function formatChainage(metres: number): string {
  if (!Number.isInteger(metres) || metres < 0) {
    throw new ValidationError(
      `Cannot format invalid chainage metres: ${metres}. Must be a non-negative integer.`
    );
  }
  const km = Math.floor(metres / 1000);
  const rem = metres % 1000;
  return `${km}+${String(rem).padStart(3, "0")}`;
}

export function formatChainageRange(start: number, end: number): string {
  return `${formatChainage(start)} to ${formatChainage(end)}`;
}

export function validateChainageRange(
  start: number,
  end: number,
  bounds?: { min?: number; max?: number }
): ChainageInterval {
  if (!Number.isInteger(start) || !Number.isInteger(end)) {
    throw new ValidationError("Chainage start and end must be integer metres.");
  }
  if (start < 0 || end < 0) {
    throw new ValidationError("Chainage values cannot be negative.");
  }
  if (start >= end) {
    throw new ValidationError(
      `Invalid chainage range: start (${formatChainage(start)}) must be strictly less than end (${formatChainage(end)}).`
    );
  }
  if (bounds?.min !== undefined && start < bounds.min) {
    throw new ValidationError(
      `Chainage start ${formatChainage(start)} is below package start ${formatChainage(bounds.min)}.`
    );
  }
  if (bounds?.max !== undefined && end > bounds.max) {
    throw new ValidationError(
      `Chainage end ${formatChainage(end)} exceeds package end ${formatChainage(bounds.max)}.`
    );
  }
  return { start, end };
}

export function getIntervalLength(interval: ChainageInterval): number {
  return Math.max(0, interval.end - interval.start);
}

/**
 * Checks whether two half-open intervals [start, end) overlap.
 * Adjacent intervals like [0, 500] and [500, 1000] do NOT overlap.
 */
export function intervalsOverlap(a: ChainageInterval, b: ChainageInterval): boolean {
  return Math.max(a.start, b.start) < Math.min(a.end, b.end);
}

export function findOverlappingIntervals<T extends ChainageInterval>(
  target: ChainageInterval,
  existing: T[]
): T[] {
  return existing.filter((item) => intervalsOverlap(target, item));
}

export function getIntervalIntersection(
  a: ChainageInterval,
  b: ChainageInterval
): ChainageInterval | null {
  const start = Math.max(a.start, b.start);
  const end = Math.min(a.end, b.end);
  if (start < end) {
    return { start, end };
  }
  return null;
}

/**
 * Merges overlapping or contiguous (touching) intervals into sorted disjoint intervals.
 */
export function mergeIntervals(intervals: ChainageInterval[]): ChainageInterval[] {
  const valid = intervals
    .filter((i) => Number.isInteger(i.start) && Number.isInteger(i.end) && i.start < i.end)
    .map((i) => ({ start: i.start, end: i.end }))
    .sort((a, b) => a.start - b.start || a.end - b.end);

  if (valid.length === 0) return [];

  const merged: ChainageInterval[] = [valid[0]];
  for (let i = 1; i < valid.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = valid[i];
    if (curr.start <= prev.end) {
      prev.end = Math.max(prev.end, curr.end);
    } else {
      merged.push(curr);
    }
  }
  return merged;
}

/**
 * Computes total unique covered length in metres without double-counting overlaps.
 */
export function calculateUnionLength(intervals: ChainageInterval[]): number {
  return mergeIntervals(intervals).reduce((sum, iv) => sum + (iv.end - iv.start), 0);
}

/**
 * Returns uncovered sub-intervals inside `required` that are NOT covered by `covered`.
 */
export function findUncoveredGaps(
  required: ChainageInterval,
  covered: ChainageInterval[]
): ChainageInterval[] {
  if (required.start >= required.end) return [];

  const mergedCovered = mergeIntervals(covered);
  const gaps: ChainageInterval[] = [];
  let cursor = required.start;

  for (const iv of mergedCovered) {
    if (iv.end <= cursor) continue;
    if (iv.start >= required.end) break;

    if (iv.start > cursor) {
      gaps.push({
        start: cursor,
        end: Math.min(iv.start, required.end),
      });
    }
    cursor = Math.max(cursor, Math.min(iv.end, required.end));
    if (cursor >= required.end) break;
  }

  if (cursor < required.end) {
    gaps.push({ start: cursor, end: required.end });
  }

  return gaps;
}

/**
 * Subtracts `toRemove` from `base`, returning 0, 1, or 2 remaining intervals.
 */
export function subtractInterval(
  base: ChainageInterval,
  toRemove: ChainageInterval
): ChainageInterval[] {
  if (!intervalsOverlap(base, toRemove)) {
    return [{ start: base.start, end: base.end }];
  }
  const result: ChainageInterval[] = [];
  if (toRemove.start > base.start) {
    result.push({ start: base.start, end: toRemove.start });
  }
  if (toRemove.end < base.end) {
    result.push({ start: toRemove.end, end: base.end });
  }
  return result;
}

/**
 * Subtracts multiple intervals from `base`.
 */
export function subtractIntervals(
  base: ChainageInterval,
  removals: ChainageInterval[]
): ChainageInterval[] {
  return findUncoveredGaps(base, removals);
}

/**
 * Splits an interval at the given interior split points into contiguous pieces.
 */
export function splitInterval(
  interval: ChainageInterval,
  splitPoints: number[]
): ChainageInterval[] {
  const uniquePoints = Array.from(
    new Set(
      splitPoints.filter(
        (p) => Number.isInteger(p) && p > interval.start && p < interval.end
      )
    )
  ).sort((a, b) => a - b);

  const points = [interval.start, ...uniquePoints, interval.end];
  const pieces: ChainageInterval[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    pieces.push({ start: points[i], end: points[i + 1] });
  }
  return pieces;
}

/**
 * Validates partial approval split:
 * - All approved and rejected segments must have valid start < end
 * - All must stay within parent RFI range
 * - No approved/rejected segment may overlap any other segment
 * - Combined segments must completely partition the parent RFI range
 */
export function validatePartialApprovalRanges(
  parent: ChainageInterval,
  approved: ChainageInterval[],
  rejected: ChainageInterval[]
): void {
  if (approved.length === 0) {
    throw new ValidationError("Partial approval requires at least one approved segment.");
  }
  if (rejected.length === 0) {
    throw new ValidationError("Partial approval requires at least one rejected segment.");
  }

  const allSegments = [
    ...approved.map((s, idx) => ({ ...s, kind: "approved" as const, idx })),
    ...rejected.map((s, idx) => ({ ...s, kind: "rejected" as const, idx })),
  ];

  for (const seg of allSegments) {
    if (!Number.isInteger(seg.start) || !Number.isInteger(seg.end) || seg.start >= seg.end) {
      throw new ValidationError(
        `Invalid ${seg.kind} range: start (${seg.start}) must be less than end (${seg.end}).`
      );
    }
    if (seg.start < parent.start || seg.end > parent.end) {
      throw new ValidationError(
        `${seg.kind} segment ${formatChainageRange(seg.start, seg.end)} falls outside RFI range ${formatChainageRange(parent.start, parent.end)}.`
      );
    }
  }

  // Sort and ensure pairwise disjointness
  const sorted = [...allSegments].sort((a, b) => a.start - b.start || a.end - b.end);
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (curr.start < prev.end) {
      throw new ValidationError(
        `Segments overlap: ${formatChainageRange(prev.start, prev.end)} (${prev.kind}) overlaps ${formatChainageRange(curr.start, curr.end)} (${curr.kind}).`
      );
    }
  }

  // Ensure complete coverage of parent RFI range
  const gaps = findUncoveredGaps(parent, allSegments);
  if (gaps.length > 0) {
    const gapDesc = gaps.map((g) => formatChainageRange(g.start, g.end)).join(", ");
    throw new ValidationError(
      `Approved and rejected segments must cover the full RFI range ${formatChainageRange(parent.start, parent.end)}. Uncovered gap(s): ${gapDesc}.`
    );
  }
}
