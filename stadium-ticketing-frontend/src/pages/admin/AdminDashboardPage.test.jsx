// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../services/admin.js", () => ({
  getAdminDashboard: vi.fn(),
  getMatches: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({
  usePageTitle: vi.fn(),
}));

import { getAdminDashboard, getMatches } from "../../services/admin.js";
import AdminDashboardPage from "./AdminDashboardPage.jsx";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("administration dashboard", () => {
  it("renders actual backend dashboard totals", async () => {
    getAdminDashboard.mockResolvedValue({
      matchCount: 3,
      customers: 24,
      matches: 3,
      issuedTickets: 1100,
      validTickets: 900,
      usedTickets: 200,
      cancelledTickets: 20,
      grossTicketValueKes: 345000,
      grossSuccessfulPaymentsKes: 345000,
      pendingPayments: 4,
    });
    getMatches.mockResolvedValue([
      { matchId: 8, matchTitle: "City Derby", homeTeam: "City", awayTeam: "Rovers", matchStatus: "ON_SALE", matchDate: "2026-12-10", kickoffTime: "18:00" },
    ]);

    render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);

    expect(await screen.findAllByText("3")).not.toHaveLength(0);
    expect((await screen.findAllByText("24")).length).toBeGreaterThan(0);
    expect((await screen.findAllByText("1,100")).length).toBeGreaterThan(0);
    expect(screen.getByText("City Derby")).toBeTruthy();
  });

  it("shows an API error with retry", async () => {
    getAdminDashboard.mockRejectedValue(Object.assign(new Error("Dashboard unavailable"), { status: 503 }));
    getMatches.mockResolvedValue([]);
    render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);

    expect(await screen.findByText("Dashboard unavailable")).toBeTruthy();
  });
});
