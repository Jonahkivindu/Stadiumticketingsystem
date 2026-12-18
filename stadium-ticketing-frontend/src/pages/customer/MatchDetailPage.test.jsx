// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../../services/matches.js", () => ({
  getMatchAvailability: vi.fn(),
  getMatchPrices: vi.fn(),
  getPublishedMatch: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({ usePageTitle: vi.fn() }));
vi.mock("../../components/customer/StadiumImage.jsx", () => ({
  default: () => <div aria-hidden="true" />,
}));

import {
  getMatchAvailability,
  getMatchPrices,
  getPublishedMatch,
} from "../../services/matches.js";
import { formatMatchDate } from "../../utils/format.js";
import MatchDetailPage from "./MatchDetailPage.jsx";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("shows the backend schedule/status and sends the same match id to seat selection", async () => {
  const now = Date.now();
  const match = {
    id: 44,
    title: "Live Match",
    description: "Published event",
    kickoffAt: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
    salesOpenAt: new Date(now - 60 * 60 * 1000).toISOString(),
    salesCloseAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
    matchStatus: "SCHEDULED",
    publicationStatus: "PUBLISHED",
    stadium: { name: "City Stadium" },
  };
  getPublishedMatch.mockResolvedValue(match);
  getMatchPrices.mockResolvedValue([]);
  getMatchAvailability.mockResolvedValue({ available: 12, total: 100 });

  render(
    <MemoryRouter initialEntries={["/customer/matches/44"]}>
      <Routes>
        <Route path="/customer/matches/:matchId" element={<MatchDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );

  expect(await screen.findByText("SCHEDULED")).toBeTruthy();
  expect(screen.getAllByText(formatMatchDate(match.kickoffAt)).length).toBeGreaterThan(0);
  const seatsLink = await screen.findByRole("link", { name: /choose a seat/i });
  expect(seatsLink.getAttribute("href")).toBe("/customer/matches/44/seats");
  expect(getPublishedMatch).toHaveBeenCalledWith("44", expect.any(Object));
  expect(getMatchPrices).toHaveBeenCalledWith("44", expect.any(Object));
  expect(getMatchAvailability).toHaveBeenCalledWith("44", expect.any(Object));
});

it("renders the current match-specific price returned by the pricing service", async () => {
  const now = Date.now();
  const match = {
    id: 45,
    title: "Current Price Match",
    kickoffAt: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
    salesOpenAt: new Date(now - 60 * 60 * 1000).toISOString(),
    salesCloseAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
    matchStatus: "SCHEDULED",
    publicationStatus: "PUBLISHED",
    stadium: { name: "City Stadium" },
  };
  getPublishedMatch.mockResolvedValue(match);
  getMatchPrices.mockResolvedValue([
    { matchId: 45, ticketClassId: 4, ticketClass: "Regular", price: "1250.00", currency: "KES" },
  ]);
  getMatchAvailability.mockResolvedValue({ available: 8, total: 100 });

  render(
    <MemoryRouter initialEntries={["/customer/matches/45"]}>
      <Routes>
        <Route path="/customer/matches/:matchId" element={<MatchDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );

  const regularCard = (await screen.findByText("Regular")).closest(".ticket-class");
  expect(regularCard.querySelector(".ticket-class__price").textContent).toMatch(/1,250/);
  expect(getMatchPrices).toHaveBeenCalledWith("45", expect.any(Object));
});
