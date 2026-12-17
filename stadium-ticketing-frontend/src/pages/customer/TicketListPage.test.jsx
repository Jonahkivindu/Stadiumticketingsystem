// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../services/tickets.js", () => ({
  getCustomerTickets: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({
  usePageTitle: vi.fn(),
}));

import { getCustomerTickets } from "../../services/tickets.js";
import TicketListPage from "./TicketListPage.jsx";

const ticket = {
  id: 22,
  ticketNumber: "TKT-22-2026",
  matchId: 8,
  matchTitle: "City Derby",
  kickoffAt: "2026-12-10T18:00:00Z",
  stadium: "National Stadium",
  ticketClass: "WEST",
  status: "USED",
  seatCode: "W-14",
  finalPrice: "1500.00",
};

function renderPage() {
  return render(<MemoryRouter><TicketListPage /></MemoryRouter>);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("customer ticket list", () => {
  it("loads backend tickets and filters by their authoritative status", async () => {
    getCustomerTickets.mockResolvedValue([ticket]);
    renderPage();

    expect(await screen.findByText("City Derby")).toBeTruthy();
    expect(screen.getByText("TKT-22-2026")).toBeTruthy();
    expect(screen.getAllByText("Used").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /valid/i }));
    expect(screen.getByText("No matching tickets")).toBeTruthy();
  });

  it("shows a real empty state when the customer has no tickets", async () => {
    getCustomerTickets.mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText("No tickets have been issued yet")).toBeTruthy();
    expect(screen.getByRole("link", { name: /explore matches/i }).getAttribute("href")).toBe("/customer/matches");
  });

  it("surfaces API errors and offers a retry", async () => {
    getCustomerTickets
      .mockRejectedValueOnce(Object.assign(new Error("Service unavailable"), { status: 503 }))
      .mockResolvedValueOnce([ticket]);
    renderPage();

    expect(await screen.findByText("Service unavailable")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    await waitFor(() => expect(getCustomerTickets).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("City Derby")).toBeTruthy();
  });
});
