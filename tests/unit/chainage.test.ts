import { describe, expect, it } from "vitest";
import {
  calculateUnionLength,
  findOverlappingIntervals,
  findUncoveredGaps,
  formatChainage,
  formatChainageRange,
  getIntervalIntersection,
  getIntervalLength,
  intervalsOverlap,
  mergeIntervals,
  parseChainage,
  splitInterval,
  subtractInterval,
  validateChainageRange,
  validatePartialApprovalRanges,
} from "@/modules/chainage/chainage";
import { ValidationError } from "@/lib/errors";

describe("Chainage Parser & Formatter", () => {
  it("parses valid KM+MMM strings and integer metres", () => {
    expect(parseChainage("0+000")).toBe(0);
    expect(parseChainage("10+000")).toBe(10000);
    expect(parseChainage("10+500")).toBe(10500);
    expect(parseChainage("14+600")).toBe(14600);
    expect(parseChainage(" 2+050 ")).toBe(2050);
    expect(parseChainage("750")).toBe(750);
    expect(parseChainage(12345)).toBe(12345);
  });

  it("rejects invalid chainage formats", () => {
    expect(() => parseChainage("-1+000")).toThrow(ValidationError);
    expect(() => parseChainage("10+50")).toThrow(ValidationError);
    expect(() => parseChainage("10+1000")).toThrow(ValidationError);
    expect(() => parseChainage("abc")).toThrow(ValidationError);
    expect(() => parseChainage(-5)).toThrow(ValidationError);
    expect(() => parseChainage(10.5)).toThrow(ValidationError);
  });

  it("formats integer metres into KM+MMM strings", () => {
    expect(formatChainage(0)).toBe("0+000");
    expect(formatChainage(50)).toBe("0+050");
    expect(formatChainage(10000)).toBe("10+000");
    expect(formatChainage(10500)).toBe("10+500");
    expect(formatChainage(14600)).toBe("14+600");
    expect(formatChainageRange(10500, 10700)).toBe("10+500 to 10+700");
  });
});

describe("Chainage Interval Utilities", () => {
  it("detects overlapping vs adjacent intervals correctly", () => {
    expect(intervalsOverlap({ start: 0, end: 500 }, { start: 500, end: 1000 })).toBe(false);
    expect(intervalsOverlap({ start: 0, end: 600 }, { start: 500, end: 1000 })).toBe(true);
    expect(intervalsOverlap({ start: 200, end: 400 }, { start: 100, end: 800 })).toBe(true);

    const existing = [
      { id: "a", start: 0, end: 500 },
      { id: "b", start: 1000, end: 1500 },
    ];
    expect(findOverlappingIntervals({ start: 500, end: 1000 }, existing)).toHaveLength(0);
    expect(findOverlappingIntervals({ start: 450, end: 1050 }, existing)).toHaveLength(2);
  });

  it("merges overlapping and adjacent intervals and computes union length without double-counting", () => {
    const intervals = [
      { start: 0, end: 500 },
      { start: 300, end: 800 },
      { start: 800, end: 1000 },
      { start: 1500, end: 2000 },
    ];
    const merged = mergeIntervals(intervals);
    expect(merged).toEqual([
      { start: 0, end: 1000 },
      { start: 1500, end: 2000 },
    ]);
    expect(calculateUnionLength(intervals)).toBe(1500);
    expect(getIntervalLength({ start: 10000, end: 10300 })).toBe(300);
  });

  it("finds exact uncovered gaps for the Rodic GSB->WMM scenario", () => {
    const gsbApproved = [
      { start: 10000, end: 10500 },
      { start: 10700, end: 11000 },
    ];
    const wmmRequested = { start: 10000, end: 11000 };
    const gaps = findUncoveredGaps(wmmRequested, gsbApproved);
    expect(gaps).toEqual([{ start: 10500, end: 10700 }]);
    expect(formatChainageRange(gaps[0].start, gaps[0].end)).toBe("10+500 to 10+700");

    // Full coverage check
    expect(findUncoveredGaps({ start: 10000, end: 10500 }, gsbApproved)).toEqual([]);
  });

  it("splits, intersects, and subtracts intervals accurately", () => {
    expect(splitInterval({ start: 10000, end: 10500 }, [10300, 10100])).toEqual([
      { start: 10000, end: 10100 },
      { start: 10100, end: 10300 },
      { start: 10300, end: 10500 },
    ]);

    expect(
      getIntervalIntersection({ start: 10000, end: 10500 }, { start: 10200, end: 10800 })
    ).toEqual({ start: 10200, end: 10500 });

    expect(
      subtractInterval({ start: 10000, end: 11000 }, { start: 10300, end: 10700 })
    ).toEqual([
      { start: 10000, end: 10300 },
      { start: 10700, end: 11000 },
    ]);
  });

  it("validates bounds and partial approval partitions", () => {
    expect(() =>
      validateChainageRange(500, 500, { min: 0, max: 20000 })
    ).toThrow(ValidationError);
    expect(() =>
      validateChainageRange(0, 21000, { min: 0, max: 20000 })
    ).toThrow(ValidationError);

    expect(() =>
      validatePartialApprovalRanges(
        { start: 10000, end: 10500 },
        [{ start: 10000, end: 10300 }],
        [{ start: 10300, end: 10500 }]
      )
    ).not.toThrow();

    // Overlapping approved & rejected segments must fail
    expect(() =>
      validatePartialApprovalRanges(
        { start: 10000, end: 10500 },
        [{ start: 10000, end: 10350 }],
        [{ start: 10300, end: 10500 }]
      )
    ).toThrow(ValidationError);

    // Uncovered gap must fail
    expect(() =>
      validatePartialApprovalRanges(
        { start: 10000, end: 10500 },
        [{ start: 10000, end: 10200 }],
        [{ start: 10300, end: 10500 }]
      )
    ).toThrow(ValidationError);
  });
});
