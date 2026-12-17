// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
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

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

describe("gate current-session history", () => {
  it("shows authoritative backend scan records", async () => {
    getRecentGateScans.mockResolvedValue([
      { scanId: 1, ticketNumber: "TKT-22", result: "VALID", scannedAt: "2026-11-26T18:00:00Z" },
    ]);
    render(<MemoryRouter><GateScanHistoryPage /></MemoryRouter>);

    expect(await screen.findByText("Authoritative scan records returned by the backend.")).toBeTruthy();
    expect(await screen.findByText("TKT-22")).toBeTruthy();
  });

  it("filters by rejection and shows an empty state", async () => {
    getRecentGateScans.mockResolvedValue([
      { scanId: 1, ticketNumber: "TKT-22", result: "VALID", scannedAt: "2026-11-26T18:00:00Z" },
    ]);
    render(<MemoryRouter><GateScanHistoryPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "rejected" }));

    expect(await screen.findByText(/No backend scan records match/i)).toBeTruthy();
  });
});
