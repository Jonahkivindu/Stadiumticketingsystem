import { describe, expect, it } from "vitest";
import {
  buildCheckoutRequest,
  findExistingReservationPayment,
  findTicketForReservation,
  getCheckoutContributionQuote,
  isValidKenyanPhoneNumber,
  isValidPaymentResponse,
} from "./checkout.js";

describe("checkout request validation", () => {
  it("accepts backend-compatible Kenyan phone formats and rejects invalid numbers", () => {
    expect(isValidKenyanPhoneNumber("0712345678")).toBe(true);
    expect(isValidKenyanPhoneNumber("+254712345678")).toBe(true);
    expect(isValidKenyanPhoneNumber("254112345678")).toBe(true);
    expect(isValidKenyanPhoneNumber("071234567")).toBe(false);
    expect(isValidKenyanPhoneNumber("0212345678")).toBe(false);
  });

  it("sends only the exact checkout DTO fields with decimal wallet currency", () => {
    expect(
      buildCheckoutRequest({
        phoneNumber: " 0712345678 ",
        pointsToRedeem: "25",
        walletCents: 12750,
      }),
    ).toEqual({
      phoneNumber: "0712345678",
      pointsToRedeem: 25,
      walletAmount: 127.5,
    });
    expect(() =>
      buildCheckoutRequest({
        phoneNumber: "invalid",
        pointsToRedeem: 0,
        walletCents: 0,
      }),
    ).toThrow("valid Kenyan mobile number");
  });
});

describe("payment contribution quote", () => {
  const loyaltySummary = { availablePoints: 200, estimatedValueKes: 400 };
  const walletSummary = { availableCredits: 300, currency: "KES" };

  it("uses integer cents and reports an estimated loyalty contribution", () => {
    expect(
      getCheckoutContributionQuote({
        ticketAmount: "1000.00",
        pointsToRedeem: 100,
        loyaltySummary,
        walletAmount: "100.00",
        walletSummary,
      }),
    ).toMatchObject({
      valid: true,
      ticketCents: 100000,
      loyaltyCents: 20000,
      walletCents: 10000,
      mpesaCents: 70000,
      loyaltyQuoteIsEstimated: true,
    });
  });

  it("rejects fractional remaining M-Pesa amounts before submitting", () => {
    expect(
      getCheckoutContributionQuote({
        ticketAmount: "1000.00",
        walletAmount: "1.50",
        walletSummary,
      }),
    ).toMatchObject({
      valid: false,
      error: expect.stringContaining("whole number"),
    });
  });

  it("rejects contributions beyond the reported balances or amount due", () => {
    expect(
      getCheckoutContributionQuote({
        ticketAmount: "100.00",
        pointsToRedeem: 201,
        loyaltySummary,
      }).valid,
    ).toBe(false);
    expect(
      getCheckoutContributionQuote({
        ticketAmount: "100.00",
        walletAmount: "300.01",
        walletSummary,
      }).valid,
    ).toBe(false);
  });
});

describe("existing payment and ticket checks", () => {
  it("finds the existing payment for this reservation and validates its response", () => {
    const payment = {
      id: 21,
      reservationId: 14,
      method: "MPESA",
      status: "PENDING",
      amount: "1500.00",
      currency: "KES",
    };
    expect(findExistingReservationPayment([payment], 14)).toBe(payment);
    expect(isValidPaymentResponse(payment, 21, 14)).toBe(true);
    expect(isValidPaymentResponse({ ...payment, id: 22 }, 21, 14)).toBe(false);
  });

  it("matches an issued ticket only by the reservation's match and seat", () => {
    const tickets = [
      { ticketNumber: "TK-1", status: "VALID", matchId: 6, seatCode: "W-A2" },
      { ticketNumber: "TK-2", status: "VALID", matchId: 7, seatCode: "W-A1" },
    ];
    expect(findTicketForReservation(tickets, 6, "W-A2")).toBe(tickets[0]);
    expect(findTicketForReservation(tickets, 6, "W-A1")).toBeNull();
  });
});
