import { describe, expect, it } from "vitest";
import {
  getCurrentlyEligibleDiscounts,
  getDiscountOfferText,
} from "./discounts.js";

describe("discount eligibility", () => {
  it("includes the start instant but excludes the end instant and capped offers", () => {
    const now = Date.parse("2030-01-01T10:00:00Z");
    const records = [
      {
        id: 1,
        active: true,
        startsAt: "2030-01-01T10:00:00Z",
        endsAt: "2030-01-01T10:01:00Z",
        matchIds: [],
        ticketClassIds: [],
      },
      {
        id: 2,
        active: true,
        startsAt: "2030-01-01T09:00:00Z",
        endsAt: "2030-01-01T10:00:00Z",
        matchIds: [],
        ticketClassIds: [],
      },
      {
        id: 3,
        active: true,
        startsAt: "2030-01-01T09:00:00Z",
        endsAt: "2030-01-01T11:00:00Z",
        maximumTickets: 5,
        ticketsReserved: 2,
        ticketsSold: 3,
        matchIds: [],
        ticketClassIds: [],
      },
    ];

    expect(getCurrentlyEligibleDiscounts(records, 11, 2, now).map(({ id }) => id)).toEqual([1]);
  });

  it("formats fixed amount and percentage discounts without implying coupon entry", () => {
    expect(getDiscountOfferText({ type: "FIXED_AMOUNT", value: 250 })).toBe("KES 250.00 off");
    expect(
      getDiscountOfferText({
        type: "EARLY_BIRD",
        value: 15,
        maximumDiscountAmount: 500,
      }),
    ).toBe("15% off, capped at KES 500.00");
  });
});
