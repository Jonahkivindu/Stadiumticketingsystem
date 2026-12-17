import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/api.js", () => ({
  api: {
    post: vi.fn(),
  },
}));

import { api } from "../services/api.js";
import { createReservation } from "../services/reservations.js";
import {
  buildReservationRequest,
  findTicketClassPrice,
  getBookingErrorMessage,
  getReservationReviewPath,
  getReservationTimeRemaining,
  isActiveReservationHold,
  isReservationCancellable,
  isValidReservationConfirmation,
  seatSelectionReducer,
  createSeatSelectionState,
} from "./booking.js";

afterEach(() => vi.clearAllMocks());

describe("seat selection", () => {
  it("allows exactly one available seat and ignores unavailable inventory", () => {
    let state = createSeatSelectionState();
    state = seatSelectionReducer(state, {
      type: "stands/loaded",
      stands: [{ standId: 5, standName: "West" }],
    });
    state = seatSelectionReducer(state, {
      type: "sections/loaded",
      standId: 5,
      sections: [{ sectionId: 18, sectionName: "W1", ticketClass: "REGULAR" }],
    });
    state = seatSelectionReducer(state, {
      type: "seats/loaded",
      sectionId: 18,
      seats: [
        { seatId: 700, seatCode: "W1-A1", status: "AVAILABLE" },
        { seatId: 701, seatCode: "W1-A2", status: "HELD" },
        { seatId: 702, seatCode: "W1-A3", status: "BOOKED" },
      ],
    });

    state = seatSelectionReducer(state, { type: "seat/toggle", seatId: 701 });
    expect(state.selectedSeatId).toBeNull();
    state = seatSelectionReducer(state, { type: "seat/toggle", seatId: 700 });
    expect(state.selectedSeatId).toBe(700);
    state = seatSelectionReducer(state, { type: "seat/toggle", seatId: 702 });
    expect(state.selectedSeatId).toBe(700);
    state = seatSelectionReducer(state, { type: "seat/toggle", seatId: 700 });
    expect(state.selectedSeatId).toBeNull();
  });

  it("matches the backend ticket class price without guessing another class", () => {
    const prices = [
      { ticketClass: "VIP", price: "5000.00", currency: "KES" },
      { ticketClass: "Regular", price: "1000.00", currency: "KES" },
    ];

    expect(findTicketClassPrice(prices, " regular ")).toMatchObject({
      ticketClass: "Regular",
      price: 1000,
      currency: "KES",
    });
    expect(findTicketClassPrice(prices, "Premium")).toBeNull();
  });
});

describe("reservation API contract", () => {
  it("builds and sends the exact one-seat reservation request", async () => {
    const request = buildReservationRequest("42", "700");
    api.post.mockResolvedValue({ id: 81 });

    await expect(createReservation(request)).resolves.toEqual({ id: 81 });
    expect(api.post).toHaveBeenCalledOnce();
    expect(api.post).toHaveBeenCalledWith("/reservations", { matchId: 42, seatId: 700 });
    expect(request).toEqual({ matchId: 42, seatId: 700 });
    expect(() => buildReservationRequest("42", "invalid")).toThrow();
  });

  it("accepts only a valid backend hold response before review navigation", () => {
    const reservation = {
      id: 81,
      reference: "RSV-81",
      matchId: 42,
      seatId: 700,
      status: "HELD",
      finalPrice: "1000.00",
      expiresAt: "2026-12-01T10:10:00Z",
    };

    expect(isValidReservationConfirmation(reservation, 42, 700)).toBe(true);
    expect(getReservationReviewPath(reservation)).toBe("/customer/reservations/81");
    expect(isValidReservationConfirmation({ ...reservation, status: "CANCELLED" }, 42, 700)).toBe(false);
    expect(isValidReservationConfirmation(reservation, 42, 701)).toBe(false);
  });

  it("maps a stale-seat conflict to an actionable message", () => {
    expect(getBookingErrorMessage({ status: 409, code: "SEAT_NOT_AVAILABLE" })).toContain(
      "no longer available",
    );
    expect(getBookingErrorMessage({ status: 409, code: "OTHER_CONFLICT" })).toContain(
      "Refresh the seating information",
    );
  });
});

describe("reservation expiry and checkout scope", () => {
  const now = Date.parse("2026-12-01T10:00:00Z");
  const activeHold = {
    status: "HELD",
    expiresAt: "2026-12-01T10:10:00Z",
  };

  it("counts down from the backend expiry timestamp and prevents stale holds being active", () => {
    expect(getReservationTimeRemaining(activeHold.expiresAt, now)).toMatchObject({
      valid: true,
      expired: false,
      minutes: 10,
    });
    expect(isActiveReservationHold(activeHold, now)).toBe(true);
    expect(isActiveReservationHold({ ...activeHold, expiresAt: "invalid" }, now)).toBe(false);
    expect(isActiveReservationHold(activeHold, Date.parse("2026-12-01T10:10:01Z"))).toBe(false);
  });

  it("enables cancellation only for backend-cancellable reservation states", () => {
    expect(isReservationCancellable({ status: "HELD" })).toBe(true);
    expect(isReservationCancellable({ status: "PAYMENT_PENDING" })).toBe(true);
    expect(isReservationCancellable({ status: "PAID" })).toBe(false);
    expect(isReservationCancellable({ status: "EXPIRED" })).toBe(false);
  });
});
