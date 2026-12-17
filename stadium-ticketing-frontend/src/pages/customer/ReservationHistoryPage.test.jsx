// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../services/reservations.js", () => ({
  getCustomerReservations: vi.fn(),
}));
vi.mock("../../services/payments.js", () => ({
  getCustomerPayments: vi.fn(),
}));
vi.mock("../../services/tickets.js", () => ({
  getCustomerTickets: vi.fn(),
}));
vi.mock("../../services/matches.js", () => ({
  getPublishedMatch: vi.fn(),
}));
vi.mock("../../services/seats.js", () => ({
  getMatchSeatMap: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({
  usePageTitle: vi.fn(),
}));

import { getPublishedMatch } from "../../services/matches.js";
import { getCustomerPayments } from "../../services/payments.js";
import { getCustomerReservations } from "../../services/reservations.js";
import { getMatchSeatMap } from "../../services/seats.js";
import { getCustomerTickets } from "../../services/tickets.js";
import ReservationHistoryPage from "./ReservationHistoryPage.jsx";

const reservation = {
  id: 81,
  reference: "RSV-81",
  matchId: 7,
  seatId: 12,
  status: "CONFIRMED",
  originalPrice: "1200.00",
  finalPrice: "1200.00",
  expiresAt: null,
};

function renderPage() {
  return render(<MemoryRouter><ReservationHistoryPage /></MemoryRouter>);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("customer reservation history", () => {
  it("loads real reservation status and links only matched payment and ticket records", async () => {
    getCustomerReservations.mockResolvedValue([reservation]);
    getCustomerPayments.mockResolvedValue([{
      id: 91,
      reference: "PAY-91",
      reservationId: 81,
      method: "MPESA",
      status: "SUCCESSFUL",
      amount: "1200.00",
      currency: "KES",
    }]);
    getCustomerTickets.mockResolvedValue([{
      id: 101,
      ticketNumber: "TKT-101",
      matchId: 7,
      status: "VALID",
      seatCode: "W-12",
    }]);
    getPublishedMatch.mockResolvedValue({
      id: 7,
      title: "City Derby",
      kickoffAt: "2026-12-10T18:00:00Z",
      stadium: { name: "National Stadium", location: "Nairobi" },
    });
    getMatchSeatMap.mockResolvedValue([{
      seatId: 12,
      seatCode: "W-12",
      standName: "West Stand",
      sectionName: "W1",
      row: "A",
      ticketClass: "WEST",
    }]);

    renderPage();

    expect(await screen.findByText("City Derby")).toBeTruthy();
    expect(screen.getAllByText("Confirmed").length).toBeGreaterThan(0);
    expect(screen.getByText("RSV-81")).toBeTruthy();
    expect(screen.getByText("SUCCESSFUL")).toBeTruthy();
    expect(screen.getByRole("link", { name: /view ticket/i }).getAttribute("href")).toBe("/customer/tickets/101");
    expect(screen.getByRole("link", { name: /payment status/i }).getAttribute("href")).toBe("/customer/payment-status/91");
    expect(screen.getByText(/does not include a creation timestamp or payment status/i)).toBeTruthy();
  });

  it("shows a clear empty history without inventing reservation data", async () => {
    getCustomerReservations.mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText("No reservations yet")).toBeTruthy();
    expect(screen.getByRole("link", { name: /browse matches/i }).getAttribute("href")).toBe("/customer/matches");
    expect(getCustomerPayments).not.toHaveBeenCalled();
  });
});
