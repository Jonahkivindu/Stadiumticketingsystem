// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../services/loyalty.js", () => ({
  getCustomerLoyaltySummary: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({
  usePageTitle: vi.fn(),
}));

import { getCustomerLoyaltySummary } from "../../services/loyalty.js";
import LoyaltyPage from "./LoyaltyPage.jsx";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("customer loyalty page", () => {
  it("shows the backend balance and lifetime totals", async () => {
    getCustomerLoyaltySummary.mockResolvedValue({
      customerId: 12,
      availablePoints: 340,
      lifetimePointsEarned: 900,
      lifetimePointsRedeemed: 560,
    });

    render(<MemoryRouter><LoyaltyPage /></MemoryRouter>);

    expect(await screen.findByText("340")).toBeTruthy();
    expect(screen.getByText("900")).toBeTruthy();
    expect(screen.getByText("560")).toBeTruthy();
  });

  it("does not invent unsupported tier or rule data", async () => {
    getCustomerLoyaltySummary.mockResolvedValue({
      availablePoints: 1,
      lifetimePointsEarned: 1,
      lifetimePointsRedeemed: 0,
    });
    render(<MemoryRouter><LoyaltyPage /></MemoryRouter>);

    expect(await screen.findByText("Backend-controlled earning and redemption")).toBeTruthy();
    expect(screen.getByText(/does not expose earning rules/i)).toBeTruthy();
  });
});
