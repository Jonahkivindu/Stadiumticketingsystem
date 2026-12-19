// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../context/AuthContext.jsx", () => ({
  useAuth: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({
  usePageTitle: vi.fn(),
}));
vi.mock("../../services/tickets.js", () => ({
  getRecentGateScans: vi.fn(),
}));

import { useAuth } from "../../context/AuthContext.jsx";
import { getRecentGateScans } from "../../services/tickets.js";
import GateDashboardPage from "./GateDashboardPage.jsx";

const scans = [
  { scanId: 1, ticketNumber: "TKT-101", matchId: 7, result: "VALID", scannedAt: "2026-12-19T10:00:00Z" },
  { scanId: 2, ticketNumber: "TKT-102", matchId: 7, result: "ALREADY_USED", scannedAt: "2026-12-19T10:01:00Z" },
  { scanId: 3, ticketNumber: null, matchId: 7, result: "INVALID_TICKET", scannedAt: "2026-12-19T10:02:00Z" },
  { scanId: 4, ticketNumber: "TKT-104", matchId: 8, result: "CANCELLED", scannedAt: "2026-12-19T10:03:00Z" },
  { scanId: 5, ticketNumber: "TKT-105", matchId: 8, result: "MATCH_CANCELLED", scannedAt: "2026-12-19T10:04:00Z" },
  { scanId: 6, ticketNumber: "TKT-106", matchId: 8, result: "WRONG_MATCH", scannedAt: "2026-12-19T10:05:00Z" },
];

function renderDashboard() {
  return render(<MemoryRouter><GateDashboardPage /></MemoryRouter>);
}

function statValue(label) {
  return screen.getByText(label).closest("article").querySelector("strong").textContent;
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuth.mockReturnValue({ user: { fullName: "Gate Attendant" } });
  getRecentGateScans.mockResolvedValue(scans);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Gate Attendance dashboard", () => {
  it("shows attendant identity, current time, scanner and history shortcuts", async () => {
    renderDashboard();

    expect(await screen.findByRole("heading", { name: "Gate Attendance" })).toBeTruthy();
    expect(screen.getByText("Gate Attendant")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Open QR Scanner/ }).getAttribute("href")).toBe("/gate/scanner");
    expect(screen.getAllByRole("link").some((link) => link.getAttribute("href") === "/gate/scan-history")).toBe(true);
    expect(screen.getByText(/Counts reflect the latest up to 6 records/)).toBeTruthy();
    expect(getRecentGateScans).toHaveBeenCalledWith({ signal: expect.any(AbortSignal) });
  });

  it("counts successful, duplicate, invalid, cancelled and other backend outcomes separately", async () => {
    renderDashboard();

    await screen.findByText("TKT-101");
    expect(statValue("Successful entries")).toBe("1");
    expect(statValue("Duplicate attempts")).toBe("1");
    expect(statValue("Invalid tickets")).toBe("1");
    expect(statValue("Cancelled outcomes")).toBe("2");
    expect(statValue("Other outcomes")).toBe("1");
    expect(screen.getAllByText("Match #7").length).toBeGreaterThan(0);
  });

  it("shows the backend activity empty state and zero only for an actual empty response", async () => {
    getRecentGateScans.mockResolvedValueOnce([]);
    renderDashboard();

    expect(await screen.findByText("No backend scan records have been returned yet.")).toBeTruthy();
    expect(statValue("Successful entries")).toBe("0");
    expect(statValue("Other outcomes")).toBe("0");
  });

  it("marks statistics unavailable on API errors and retries without showing fabricated zeroes", async () => {
    getRecentGateScans
      .mockRejectedValueOnce(new Error("Scan history unavailable"))
      .mockResolvedValueOnce(scans);
    renderDashboard();

    expect(await screen.findByText("Scan history unavailable")).toBeTruthy();
    expect(statValue("Successful entries")).toBe("Unavailable");
    expect(screen.getByRole("alert")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByText("TKT-101");
    expect(statValue("Successful entries")).toBe("1");
    expect(getRecentGateScans).toHaveBeenCalledTimes(2);
  });

  it("shows only actual returned records and no personal customer details", async () => {
    getRecentGateScans.mockResolvedValueOnce([
      { ...scans[0], customerName: "Private Customer", rawQrToken: "secret-qr-token" },
    ]);
    renderDashboard();

    const activity = await screen.findByRole("region", { name: "Recent scan activity" });
    expect(within(activity).getByText("TKT-101")).toBeTruthy();
    expect(within(activity).queryByText("Private Customer")).toBeNull();
    expect(within(activity).queryByText("secret-qr-token")).toBeNull();
  });
});
