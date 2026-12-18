// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../../services/admin.js", () => ({
  cancelMatch: vi.fn(),
  completeMatch: vi.fn(),
  getMatch: vi.fn(),
  getMatchPrices: vi.fn(),
  publishMatch: vi.fn(),
  postponeMatch: vi.fn(),
  rescheduleMatch: vi.fn(),
  unpublishMatch: vi.fn(),
  updateMatch: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({ usePageTitle: vi.fn() }));

import { getMatch, getMatchPrices, updateMatch } from "../../services/admin.js";
import AdminMatchDetailPage from "./AdminMatchDetailPage.jsx";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("loads a draft by its backend id and refreshes the detail after editing", async () => {
  let latestMatch = {
    id: 52,
    title: "Draft Cup Final",
    description: "Scheduled event",
    kickoffAt: "2027-01-15T17:00:00.000Z",
    salesOpenAt: null,
    salesCloseAt: null,
    matchStatus: "SCHEDULED",
    publicationStatus: "DRAFT",
  };
  getMatch.mockImplementation(async () => latestMatch);
  updateMatch.mockImplementation(async (id, values) => {
    latestMatch = {
      ...latestMatch,
      ...values,
      id,
      title: values.title,
      kickoffAt: "2027-01-15T17:00:00.000Z",
    };
    return latestMatch;
  });

  render(
    <MemoryRouter initialEntries={["/admin/matches/52"]}>
      <Routes>
        <Route path="/admin/matches/:matchId" element={<AdminMatchDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );

  expect(await screen.findByRole("heading", { name: "Draft Cup Final" })).toBeTruthy();
  expect(getMatch).toHaveBeenCalledWith("52", expect.any(Object));
  expect(getMatchPrices).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Edit match" }));
  const form = screen.getByRole("form", { name: "Edit match details" });
  fireEvent.change(within(form).getByLabelText("Match title"), {
    target: { value: "Updated Cup Final" },
  });
  fireEvent.submit(form);

  expect(updateMatch).toHaveBeenCalledWith(52, expect.objectContaining({
    title: "Updated Cup Final",
  }));
  expect(await screen.findByRole("status")).toBeTruthy();
  await waitFor(() => expect(getMatch).toHaveBeenCalledTimes(2));
  expect(await screen.findByRole("heading", { name: "Updated Cup Final" })).toBeTruthy();
});
