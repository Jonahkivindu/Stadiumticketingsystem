// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";

vi.mock("../services/matches.js", () => ({
  getMatchPrices: vi.fn(),
  getPublishedMatch: vi.fn(),
}));
vi.mock("../services/seats.js", () => ({
  getMatchStands: vi.fn(),
  getSectionSeats: vi.fn(),
  getStandSections: vi.fn(),
}));

import { getMatchPrices, getPublishedMatch } from "../services/matches.js";
import {
  getMatchStands,
  getSectionSeats,
  getStandSections,
} from "../services/seats.js";
import useSeatSelection from "./useSeatSelection.js";

const publishedMatch = {
  id: 45,
  title: "Current Price Match",
  kickoffAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
  salesOpenAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
  salesCloseAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  matchStatus: "SCHEDULED",
  publicationStatus: "PUBLISHED",
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("customer seat-selection prices", () => {
  it("loads the latest match price on a fresh seat-selection visit", async () => {
    getPublishedMatch.mockResolvedValue(publishedMatch);
    getMatchStands.mockResolvedValue([{ standId: 1, standName: "North Stand" }]);
    getStandSections.mockResolvedValue([]);
    getSectionSeats.mockResolvedValue([]);
    getMatchPrices
      .mockResolvedValueOnce([
        { matchId: 45, ticketClass: "Regular", price: "1200.00", currency: "KES" },
      ])
      .mockResolvedValueOnce([
        { matchId: 45, ticketClass: "Regular", price: "1750.00", currency: "KES" },
      ]);

    const firstVisit = renderHook(() => useSeatSelection("45"));
    await waitFor(() => {
      expect(firstVisit.result.current.prices[0]?.price).toBe("1200.00");
    });
    firstVisit.unmount();

    const nextVisit = renderHook(() => useSeatSelection("45"));
    await waitFor(() => {
      expect(nextVisit.result.current.prices[0]?.price).toBe("1750.00");
    });
    expect(getMatchPrices).toHaveBeenLastCalledWith("45", expect.any(Object));
  });
});
