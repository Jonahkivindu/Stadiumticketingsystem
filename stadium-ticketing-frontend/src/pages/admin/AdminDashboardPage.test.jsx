// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../services/admin.js", () => ({
  getAdminDashboard: vi.fn(),
  getMatches: vi.fn(),
}));
vi.mock("../../context/AuthContext.jsx", () => ({
  useAuth: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({
  usePageTitle: vi.fn(),
}));

import { useAuth } from "../../context/AuthContext.jsx";
import { getAdminDashboard, getMatches } from "../../services/admin.js";
import { formatStadiumDateTime } from "../../utils/matchDateTime.js";
import AdminDashboardPage, { getUpcomingMatches } from "./AdminDashboardPage.jsx";

const reportSummary = {
  customers: 24,
  matches: 3,
  issuedTickets: 1100,
  validTickets: 900,
  usedTickets: 200,
  cancelledTickets: 20,
  grossSuccessfulPaymentsKes: 345000,
  pendingPayments: 4,
};

const matchRecord = {
  id: 8,
  title: "City Derby",
  kickoffAt: "2099-12-10T18:00:00Z",
  matchStatus: "SCHEDULED",
  publicationStatus: "PUBLISHED",
  salesOpenAt: null,
  salesCloseAt: null,
};

function renderPage(roles = ["SUPER_ADMIN"]) {
  useAuth.mockReturnValue({ user: { roles } });
  return render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuth.mockReturnValue({ user: { roles: ["SUPER_ADMIN"] } });
  getAdminDashboard.mockResolvedValue(reportSummary);
  getMatches.mockResolvedValue([matchRecord]);
});

afterEach(() => cleanup());

describe("administration dashboard", () => {
  it("loads reports and admin matches for SUPER_ADMIN", async () => {
    renderPage();

    expect(await screen.findByText("City Derby")).toBeTruthy();
    expect(screen.getByLabelText("Backend summary")).toBeTruthy();
    expect(getAdminDashboard).toHaveBeenCalledTimes(1);
    expect(getMatches).toHaveBeenCalledTimes(1);
  });

  it("loads reports only for REPORTING_OFFICER", async () => {
    renderPage(["REPORTING_OFFICER"]);

    expect(await screen.findByLabelText("Backend summary")).toBeTruthy();
    expect(screen.queryByLabelText("Upcoming matches")).toBeNull();
    expect(getAdminDashboard).toHaveBeenCalledTimes(1);
    expect(getMatches).not.toHaveBeenCalled();
  });

  it("loads authorized reports only for FINANCE_OFFICER", async () => {
    renderPage(["FINANCE_OFFICER"]);

    expect(await screen.findByLabelText("Backend summary")).toBeTruthy();
    expect(screen.queryByLabelText("Upcoming matches")).toBeNull();
    expect(getAdminDashboard).toHaveBeenCalledTimes(1);
    expect(getMatches).not.toHaveBeenCalled();
  });

  it("loads admin matches only for TICKETING_MANAGER", async () => {
    renderPage(["TICKETING_MANAGER"]);

    expect(await screen.findByText("City Derby")).toBeTruthy();
    expect(screen.queryByLabelText("Backend summary")).toBeNull();
    expect(getMatches).toHaveBeenCalledTimes(1);
    expect(getAdminDashboard).not.toHaveBeenCalled();
  });

  it.each(["STADIUM_ADMIN", "CUSTOMER_SUPPORT", "GATE_ATTENDANT"])(
    "does not call dashboard endpoints for %s",
    async (role) => {
      renderPage([role]);

      expect(await screen.findByText(/No dashboard sections are available/)).toBeTruthy();
      expect(getAdminDashboard).not.toHaveBeenCalled();
      expect(getMatches).not.toHaveBeenCalled();
    },
  );

  it("maps actual Match fields, links by id, and reads the report count from matches", async () => {
    renderPage();

    const matchLink = await screen.findByRole("link", { name: /City Derby/ });
    expect(matchLink.getAttribute("href")).toBe("/admin/matches/8");
    expect(matchLink.textContent).toContain("SCHEDULED");
    expect(matchLink.textContent).toContain(formatStadiumDateTime(matchRecord.kickoffAt));
    expect(matchLink.textContent).not.toContain("vs");

    const matchCount = screen.getByText("Match count").parentElement.querySelector("dd");
    expect(matchCount.textContent).toBe("3");
    expect(screen.getByText("Gross successful payments")).toBeTruthy();
  });

  it("excludes past, cancelled, completed and invalid kickoff records, then sorts and limits results", () => {
    const now = Date.parse("2026-01-01T00:00:00Z");
    const offsets = [9, 2, 1, 10, 3, 7, 5, 4, 8, 6];
    const futureMatches = offsets.map((minutes, index) => ({
      id: index + 1,
      title: `Future ${index + 1}`,
      kickoffAt: new Date(now + minutes * 60_000).toISOString(),
      matchStatus: "SCHEDULED",
    }));
    const candidates = [
      ...futureMatches,
      { id: 20, kickoffAt: new Date(now - 60_000).toISOString(), matchStatus: "SCHEDULED" },
      { id: 21, kickoffAt: new Date(now + 60_000).toISOString(), matchStatus: "CANCELLED" },
      { id: 22, kickoffAt: new Date(now + 60_000).toISOString(), matchStatus: "COMPLETED" },
      { id: 23, kickoffAt: "not-a-date", matchStatus: "SCHEDULED" },
      { id: 24, kickoffAt: null, matchStatus: "SCHEDULED" },
    ];

    const upcoming = getUpcomingMatches(candidates, now);

    expect(upcoming).toHaveLength(8);
    expect(upcoming.map((match) => match.id)).toEqual([3, 2, 5, 8, 7, 10, 6, 9]);
  });

  it("keeps the matches section visible when report loading fails", async () => {
    getAdminDashboard.mockRejectedValueOnce(new Error("Reports unavailable"));
    renderPage();

    expect((await screen.findAllByText("Reports unavailable")).length).toBeGreaterThan(0);
    expect(await screen.findByText("City Derby")).toBeTruthy();
  });

  it("keeps the reports section visible when match loading fails", async () => {
    getMatches.mockRejectedValueOnce(new Error("Matches unavailable"));
    renderPage();

    expect((await screen.findAllByText("Matches unavailable")).length).toBeGreaterThan(0);
    expect(screen.getByText("Match count").parentElement.querySelector("dd").textContent).toBe("3");
  });
});
