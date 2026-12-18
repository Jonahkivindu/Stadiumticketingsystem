// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("../../services/discounts.js", () => ({
  getAvailableDiscounts: vi.fn(),
}));

import { getAvailableDiscounts } from "../../services/discounts.js";
import DiscountEligibility from "./DiscountEligibility.jsx";

const now = Date.now();
const offers = [
  {
    id: 1,
    name: "Derby Saver",
    description: "Save on the city derby",
    type: "PERCENTAGE",
    value: 15,
    maximumDiscountAmount: 500,
    maximumTickets: 20,
    ticketsReserved: 2,
    ticketsSold: 3,
    startsAt: new Date(now - 60_000).toISOString(),
    endsAt: new Date(now + 3_600_000).toISOString(),
    active: true,
    matchIds: [11],
    ticketClassIds: [2],
  },
  {
    id: 2,
    name: "All-match offer",
    description: null,
    type: "FIXED_AMOUNT",
    value: 250,
    maximumDiscountAmount: null,
    maximumTickets: null,
    ticketsReserved: 0,
    ticketsSold: 0,
    startsAt: new Date(now - 60_000).toISOString(),
    endsAt: new Date(now + 3_600_000).toISOString(),
    active: true,
    matchIds: [],
    ticketClassIds: [],
  },
  {
    id: 3,
    name: "Wrong match",
    type: "PERCENTAGE",
    value: 10,
    startsAt: new Date(now - 60_000).toISOString(),
    endsAt: new Date(now + 3_600_000).toISOString(),
    active: true,
    matchIds: [99],
    ticketClassIds: [2],
  },
  {
    id: 6,
    name: "Wrong class",
    type: "PERCENTAGE",
    value: 10,
    startsAt: new Date(now - 60_000).toISOString(),
    endsAt: new Date(now + 3_600_000).toISOString(),
    active: true,
    matchIds: [11],
    ticketClassIds: [1],
  },
  {
    id: 4,
    name: "Sold out offer",
    type: "PERCENTAGE",
    value: 10,
    startsAt: new Date(now - 60_000).toISOString(),
    endsAt: new Date(now + 3_600_000).toISOString(),
    active: true,
    maximumTickets: 4,
    ticketsReserved: 2,
    ticketsSold: 2,
    matchIds: [11],
    ticketClassIds: [2],
  },
  {
    id: 5,
    name: "Inactive offer",
    type: "PERCENTAGE",
    value: 10,
    startsAt: new Date(now - 60_000).toISOString(),
    endsAt: new Date(now + 3_600_000).toISOString(),
    active: false,
    matchIds: [11],
    ticketClassIds: [2],
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  getAvailableDiscounts.mockResolvedValue(offers);
});

afterEach(() => cleanup());

describe("customer discount visibility", () => {
  it("shows only active current offers applicable to the selected match and class", async () => {
    render(<DiscountEligibility matchId="11" ticketClassId={2} />);

    expect(await screen.findByText("Derby Saver")).toBeTruthy();
    expect(screen.getByText("All-match offer")).toBeTruthy();
    expect(screen.getByText("15% off, capped at KES 500.00")).toBeTruthy();
    expect(screen.getByText("KES 250.00 off")).toBeTruthy();
    expect(screen.getByText("An eligible discount may be applied automatically at reservation. The reservation service confirms the final amount; no code entry is supported.")).toBeTruthy();
    expect(screen.queryByText("Wrong match")).toBeNull();
    expect(screen.queryByText("Wrong class")).toBeNull();
    expect(screen.queryByText("Sold out offer")).toBeNull();
    expect(screen.queryByText("Inactive offer")).toBeNull();
  });

  it("explains that server reservation logic remains authoritative if offers fail to load", async () => {
    getAvailableDiscounts.mockRejectedValueOnce(new Error("Network unavailable"));
    render(<DiscountEligibility matchId="11" ticketClassId={2} />);

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Network unavailable",
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "The reservation service still decides the discount.",
    );
  });
});
