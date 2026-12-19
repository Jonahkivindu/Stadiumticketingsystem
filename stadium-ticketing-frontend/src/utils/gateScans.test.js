import { describe, expect, it } from "vitest";
import {
  filterGateScans,
  formatGateScanTime,
  GATE_SCAN_RESULTS,
  getGateScanLabel,
  getGateScanStatistics,
  getGateScanTone,
} from "./gateScans.js";

describe("gate scan contract helpers", () => {
  it("uses only verification result codes returned by the backend", () => {
    expect(GATE_SCAN_RESULTS).toContain("VALID");
    expect(GATE_SCAN_RESULTS).toContain("ALREADY_USED");
    expect(GATE_SCAN_RESULTS).toContain("INVALID_TICKET");
    expect(GATE_SCAN_RESULTS).not.toContain("EXCHANGED");
    expect(getGateScanLabel("MATCH_POSTPONED")).toBe("Match postponed");
  });

  it("distinguishes accepted entry, duplicate, cancelled and invalid outcomes", () => {
    expect(getGateScanTone("VALID")).toBe("accepted");
    expect(getGateScanTone("ALREADY_USED")).toBe("warning");
    expect(getGateScanTone("CANCELLED")).toBe("warning");
    expect(getGateScanTone("INVALID_TICKET")).toBe("rejected");
  });

  it("counts backend outcomes without treating rejected scans as entries", () => {
    const summary = getGateScanStatistics([
      { result: "VALID" },
      { result: "ALREADY_USED" },
      { result: "INVALID_TICKET" },
      { result: "CANCELLED" },
      { result: "MATCH_CANCELLED" },
      { result: "WRONG_MATCH" },
    ]);

    expect(summary).toEqual({
      total: 6,
      accepted: 1,
      duplicates: 1,
      invalid: 1,
      cancelled: 2,
      other: 1,
    });
  });

  it("filters actual history fields by status, search, and inclusive local dates", () => {
    const firstTimestamp = new Date(2026, 5, 14, 9, 0).toISOString();
    const secondTimestamp = new Date(2026, 5, 15, 11, 0).toISOString();
    const scans = [
      { scanId: 1, ticketNumber: "TKT-101", matchId: 7, result: "VALID", scannedAt: firstTimestamp },
      { scanId: 2, ticketNumber: "TKT-202", matchId: 8, result: "ALREADY_USED", deviceReference: "GATE-A", scannedAt: secondTimestamp },
      { scanId: 3, ticketNumber: "TKT-303", matchId: 7, result: "INVALID_TICKET", scannedAt: "invalid" },
    ];

    expect(filterGateScans(scans, { search: "gate-a", result: "ALREADY_USED" }).map((scan) => scan.scanId)).toEqual([2]);
    expect(filterGateScans(scans, { search: "match 7", result: "ALL" }).map((scan) => scan.scanId)).toEqual([1, 3]);
    expect(filterGateScans(scans, { from: "2026-06-15", to: "2026-06-15" }).map((scan) => scan.scanId)).toEqual([2]);
    expect(filterGateScans(scans, { from: "2026-06-16" })).toEqual([]);
  });

  it("returns an honest placeholder for unavailable or invalid timestamps", () => {
    expect(formatGateScanTime(null)).toBe("Time unavailable");
    expect(formatGateScanTime("not-a-date")).toBe("Time unavailable");
  });
});
