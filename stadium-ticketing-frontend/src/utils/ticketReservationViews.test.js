import { describe, expect, it } from "vitest";
import {
  getReservationGroup,
  getReservationStatusLabel,
  isValidReservationRecord,
} from "./reservationViews.js";
import {
  getTicketGroup,
  isValidTicketDetail,
  toTicketListItem,
} from "./tickets.js";

describe("ticket presentation data", () => {
  const ticket = {
    id: 21,
    ticketNumber: "TKT-2026-001",
    matchId: 7,
    status: "VALID",
    qrToken: "backend-issued-payload",
  };

  it("uses backend statuses and excludes sensitive QR payloads from ticket lists", () => {
    expect(getTicketGroup("VALID")).toBe("valid");
    expect(getTicketGroup("USED")).toBe("used");
    expect(getTicketGroup("ROLLED_OVER")).toBe("unavailable");
    expect(toTicketListItem(ticket)).not.toHaveProperty("qrToken");
    expect(isValidTicketDetail(ticket, 21)).toBe(true);
    expect(isValidTicketDetail({ ...ticket, qrToken: {} }, 21)).toBe(false);
  });
});

describe("reservation presentation data", () => {
  const reservation = {
    id: 81,
    reference: "RSV-81",
    matchId: 7,
    seatId: 12,
    status: "CONFIRMED",
    finalPrice: "1200.00",
    expiresAt: null,
  };

  it("groups only contract statuses and uses the confirmed label", () => {
    expect(getReservationGroup("HELD")).toBe("active");
    expect(getReservationGroup("PAYMENT_PENDING")).toBe("active");
    expect(getReservationGroup("CONFIRMED")).toBe("confirmed");
    expect(getReservationGroup("CANCELLED")).toBe("past");
    expect(getReservationGroup("EXPIRED")).toBe("past");
    expect(getReservationGroup("NEW_BACKEND_STATE")).toBe("other");
    expect(getReservationStatusLabel("CONFIRMED")).toBe("Confirmed");
  });

  it("validates the backend reservation shape without requiring unavailable timestamps", () => {
    expect(isValidReservationRecord(reservation)).toBe(true);
    expect(isValidReservationRecord({ ...reservation, reference: "" })).toBe(false);
  });
});
