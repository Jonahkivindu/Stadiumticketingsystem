// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../../services/reservations.js", () => ({
  cancelReservation: vi.fn(),
  getReservation: vi.fn(),
}));
vi.mock("../../services/matches.js", () => ({
  getMatchPrices: vi.fn(),
  getPublishedMatch: vi.fn(),
}));
vi.mock("../../services/seats.js", () => ({
  getMatchSeatMap: vi.fn(),
}));
vi.mock("../../services/payments.js", () => ({
  getCustomerPayments: vi.fn(),
}));
vi.mock("../../services/tickets.js", () => ({
  getCustomerTickets: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({
  usePageTitle: vi.fn(),
}));

import { getMatchPrices, getPublishedMatch } from "../../services/matches.js";
import { getCustomerPayments } from "../../services/payments.js";
import { cancelReservation, getReservation } from "../../services/reservations.js";
import { getMatchSeatMap } from "../../services/seats.js";
import { getCustomerTickets } from "../../services/tickets.js";
import ReservationReviewPage from "./ReservationReviewPage.jsx";

const heldReservation = {
  id: 81,
  reference: "RSV-81",
  matchId: 7,
  seatId: 12,
  status: "HELD",
  originalPrice: "1200.00",
  finalPrice: "1200.00",
  expiresAt: "2099-12-10T18:00:00Z",
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/customer/reservations/81"]}>
      <Routes>
        <Route path="/customer/reservations/:reservationId" element={<ReservationReviewPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function mockReservationContext() {
  getMatchPrices.mockResolvedValue([]);
  getPublishedMatch.mockResolvedValue({
    id: 7,
    title: "City Derby",
    kickoffAt: "2099-12-10T18:00:00Z",
    stadium: { name: "National Stadium" },
  });
  getMatchSeatMap.mockResolvedValue([{
    seatId: 12,
    seatCode: "W-12",
    standName: "West Stand",
    sectionName: "W1",
    row: "A",
    ticketClass: "WEST",
  }]);
  getCustomerPayments.mockResolvedValue([]);
  getCustomerTickets.mockResolvedValue([]);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("reservation detail and cancellation", () => {
  it("requires confirmation and refreshes the reservation only after backend cancellation succeeds", async () => {
    mockReservationContext();
    const cancelled = { ...heldReservation, status: "CANCELLED" };
    getReservation
      .mockResolvedValueOnce(heldReservation)
      .mockResolvedValueOnce(cancelled);
    cancelReservation.mockResolvedValue(cancelled);

    renderPage();

    expect(await screen.findByText("RSV-81")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^cancel reservation$/i }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/release this seat and cancel the hold/i)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: /^cancel reservation$/i }));

    expect(await screen.findByText("This reservation was cancelled.")).toBeTruthy();
    expect(cancelReservation).toHaveBeenCalledWith(81);
    expect(getReservation).toHaveBeenCalledTimes(2);
  });

  it("keeps the confirmation open and displays backend cancellation errors", async () => {
    mockReservationContext();
    getReservation.mockResolvedValue(heldReservation);
    cancelReservation.mockRejectedValue(Object.assign(new Error("Reservation is no longer cancellable."), { status: 409 }));

    renderPage();

    await screen.findByText("RSV-81");
    fireEvent.click(screen.getByRole("button", { name: /^cancel reservation$/i }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /^cancel reservation$/i }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Reservation is no longer cancellable.");
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("does not offer cancellation for confirmed reservations", async () => {
    mockReservationContext();
    getReservation.mockResolvedValue({ ...heldReservation, status: "CONFIRMED" });

    renderPage();

    await screen.findByText("RSV-81");
    expect(screen.queryByRole("button", { name: /^cancel reservation$/i })).toBeNull();
    expect(cancelReservation).not.toHaveBeenCalled();
  });

  it("refreshes the match price lookup but keeps the reservation's backend-confirmed total", async () => {
    mockReservationContext();
    getReservation.mockResolvedValue(heldReservation);
    getMatchPrices.mockResolvedValue([
      { matchId: 7, ticketClassId: 3, ticketClass: "WEST", price: "1750.00", currency: "KES" },
    ]);

    renderPage();

    expect(await screen.findByText("RSV-81")).toBeTruthy();
    const summary = screen.getByRole("region", { name: "City Derby" });
    expect(summary.textContent).toMatch(/1,200\.00/);
    expect(summary.textContent).not.toMatch(/1,750\.00/);
    expect(getMatchPrices).toHaveBeenCalledWith(7, expect.any(Object));
  });
});
