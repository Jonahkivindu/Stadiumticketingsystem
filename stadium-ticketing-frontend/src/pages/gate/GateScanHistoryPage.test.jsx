// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../hooks/usePageTitle.js", () => ({
  usePageTitle: vi.fn(),
}));
vi.mock("../../services/tickets.js", () => ({
  getRecentGateScans: vi.fn(),
}));

import { getRecentGateScans } from "../../services/tickets.js";
import GateScanHistoryPage from "./GateScanHistoryPage.jsx";

const scans = [
  { scanId: 1, ticketNumber: "TKT-101", matchId: 7, result: "VALID", scannedAt: new Date(2026, 5, 14, 9, 0).toISOString() },
  { scanId: 2, ticketNumber: "TKT-202", matchId: 8, result: "ALREADY_USED", deviceReference: "GATE-A", scannedAt: new Date(2026, 5, 15, 11, 0).toISOString() },
  { scanId: 3, ticketNumber: null, matchId: null, result: "INVALID_TICKET", scannedAt: "invalid" },
];

function renderHistory() {
  return render(<MemoryRouter><GateScanHistoryPage /></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  getRecentGateScans.mockResolvedValue(scans);
});

afterEach(() => cleanup());

describe("Gate Scan History", () => {
  it("renders actual backend scan fields and explains the top-100 limit", async () => {
    renderHistory();

    expect(await screen.findByText("TKT-101")).toBeTruthy();
    expect(screen.getAllByText("Match #7").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Accepted").length).toBeGreaterThan(1);
    expect(screen.getAllByText("Duplicate").length).toBeGreaterThan(1);
    expect(screen.getByText("Device: GATE-A")).toBeTruthy();
    expect(screen.getByText("Latest records · max 100")).toBeTruthy();
    expect(screen.getByText(/up to the 100 most recent records/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /next page|previous page/i })).toBeNull();
    expect(getRecentGateScans).toHaveBeenCalledWith({ signal: expect.any(AbortSignal) });
  });

  it("filters by backend result code", async () => {
    renderHistory();
    await screen.findByText("TKT-101");
    fireEvent.change(screen.getByLabelText("Result"), { target: { value: "ALREADY_USED" } });

    expect(screen.getByText("TKT-202")).toBeTruthy();
    expect(screen.queryByText("TKT-101")).toBeNull();
  });

  it("searches ticket, match, status and device fields", async () => {
    renderHistory();
    await screen.findByText("TKT-101");
    const search = screen.getByRole("searchbox", { name: "Search ticket, match, status or device" });

    fireEvent.change(search, { target: { value: "match 7" } });
    expect(screen.getByText("TKT-101")).toBeTruthy();
    expect(screen.queryByText("TKT-202")).toBeNull();

    fireEvent.change(search, { target: { value: "gate-a" } });
    expect(screen.getByText("TKT-202")).toBeTruthy();
    expect(screen.queryByText("TKT-101")).toBeNull();
  });

  it("filters by inclusive date range and excludes records with invalid dates", async () => {
    renderHistory();
    await screen.findByText("TKT-101");
    fireEvent.change(screen.getByLabelText("From date"), { target: { value: "2026-06-15" } });
    fireEvent.change(screen.getByLabelText("To date"), { target: { value: "2026-06-15" } });

    expect(screen.getByText("TKT-202")).toBeTruthy();
    expect(screen.queryByText("TKT-101")).toBeNull();
    expect(screen.queryByText("Ticket reference unavailable")).toBeNull();
  });

  it("distinguishes no backend records from filters with no results", async () => {
    renderHistory();
    await screen.findByText("TKT-101");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search ticket, match, status or device" }), {
      target: { value: "not-found" },
    });
    expect(screen.getByText("No backend records match the selected search and filters.")).toBeTruthy();
  });

  it("shows a real empty response and can reload a failed history request", async () => {
    getRecentGateScans
      .mockRejectedValueOnce(new Error("History unavailable"))
      .mockResolvedValueOnce([]);
    renderHistory();

    expect(await screen.findByText("History unavailable")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reload history" }));
    expect(await screen.findByText("No scan records have been returned by the backend yet.")).toBeTruthy();
    expect(getRecentGateScans).toHaveBeenCalledTimes(2);
  });
});
