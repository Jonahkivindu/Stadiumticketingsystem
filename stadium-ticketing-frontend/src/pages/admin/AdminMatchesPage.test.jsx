// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../../services/admin.js", () => ({
  cancelMatch: vi.fn(),
  completeMatch: vi.fn(),
  createMatch: vi.fn(),
  getMatches: vi.fn(),
  getMatchPrices: vi.fn(),
  publishMatch: vi.fn(),
  postponeMatch: vi.fn(),
  rescheduleMatch: vi.fn(),
  unpublishMatch: vi.fn(),
  updateMatch: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({ usePageTitle: vi.fn() }));

import {
  cancelMatch,
  createMatch,
  getMatches,
  publishMatch,
  postponeMatch,
  rescheduleMatch,
  updateMatch,
} from "../../services/admin.js";
import AdminMatchesPage from "./AdminMatchesPage.jsx";

const scheduledDraft = {
  id: 18,
  title: "City Cup Final",
  description: "Championship night",
  kickoffAt: "2027-01-15T17:00:00.000Z",
  salesOpenAt: "2027-01-01T06:00:00.000Z",
  salesCloseAt: "2027-01-15T16:00:00.000Z",
  matchStatus: "SCHEDULED",
  publicationStatus: "DRAFT",
};

function renderPage(match = scheduledDraft) {
  getMatches.mockResolvedValue([match]);
  return render(
    <MemoryRouter initialEntries={["/admin/matches"]}>
      <Routes>
        <Route path="/admin/matches" element={<AdminMatchesPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("admin match management", () => {
  it("maps actual backend fields into the list and supports status filters", async () => {
    renderPage();

    expect(await screen.findByText("City Cup Final")).toBeTruthy();
    expect(screen.getByText("DRAFT")).toBeTruthy();
    expect(screen.getByText("SCHEDULED")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Filter by match status"), {
      target: { value: "CANCELLED" },
    });
    expect(screen.getByText("No matches match these filters.")).toBeTruthy();
  });

  it("creates a draft using only supported match fields", async () => {
    createMatch.mockResolvedValue({
      ...scheduledDraft,
      id: 19,
      title: "New Cup Fixture",
      publicationStatus: "DRAFT",
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Create match" }));

    const form = screen.getByRole("form", { name: "Create match" });
    fireEvent.change(within(form).getByLabelText("Match title"), {
      target: { value: "New Cup Fixture" },
    });
    fireEvent.change(within(form).getByLabelText("Kickoff date and time (Africa/Nairobi)"), {
      target: { value: "2027-02-10T18:30" },
    });
    fireEvent.change(within(form).getByLabelText("Description (optional)"), {
      target: { value: "Night match" },
    });
    fireEvent.change(within(form).getByLabelText("Sales open (optional)"), {
      target: { value: "2027-02-01T09:00" },
    });
    fireEvent.change(within(form).getByLabelText("Sales close (optional)"), {
      target: { value: "2027-02-10T17:00" },
    });
    fireEvent.submit(form);

    expect((await screen.findByRole("status")).textContent).toMatch(/created as a draft/i);
    expect(createMatch).toHaveBeenCalledWith({
      title: "New Cup Fixture",
      description: "Night match",
      kickoffAt: "2027-02-10T18:30",
      salesOpenAt: "2027-02-01T09:00",
      salesCloseAt: "2027-02-10T17:00",
    });
    expect(await screen.findByText("New Cup Fixture")).toBeTruthy();
  });

  it("edits a supported match record and refreshes the displayed title", async () => {
    updateMatch.mockImplementation(async (id, values) => ({
      ...scheduledDraft,
      ...values,
      id,
      kickoffAt: "2027-01-15T17:00:00.000Z",
    }));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));

    const form = screen.getByRole("form", { name: "Edit match details" });
    fireEvent.change(within(form).getByLabelText("Match title"), {
      target: { value: "Updated Cup Final" },
    });
    fireEvent.submit(form);

    expect((await screen.findByRole("status")).textContent).toContain("Match details updated.");
    expect(updateMatch).toHaveBeenCalledWith(18, expect.objectContaining({
      title: "Updated Cup Final",
      kickoffAt: "2027-01-15T20:00",
    }));
    expect(await screen.findByText("Updated Cup Final")).toBeTruthy();
  });

  it("publishes a scheduled draft after confirmation", async () => {
    publishMatch.mockResolvedValue({ ...scheduledDraft, publicationStatus: "PUBLISHED" });
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Publish" }));

    expect(publishMatch).toHaveBeenCalledWith(18);
    expect((await screen.findByRole("status")).textContent).toMatch(/published/i);
    expect(window.confirm).toHaveBeenCalled();
  });

  it("postpones a scheduled match after confirmation", async () => {
    postponeMatch.mockResolvedValue({ ...scheduledDraft, matchStatus: "POSTPONED" });
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Postpone" }));

    expect(postponeMatch).toHaveBeenCalledWith(18);
    expect((await screen.findByRole("status")).textContent).toMatch(/postponed/i);
  });

  it("reschedules a postponed match with a future kickoff", async () => {
    const postponed = { ...scheduledDraft, matchStatus: "POSTPONED" };
    rescheduleMatch.mockResolvedValue({ ...postponed, matchStatus: "SCHEDULED" });
    renderPage(postponed);
    fireEvent.click(await screen.findByRole("button", { name: "Reschedule" }));

    const form = screen.getByLabelText("New kickoff (Africa/Nairobi)").closest("form");
    fireEvent.change(within(form).getByLabelText("New kickoff (Africa/Nairobi)"), {
      target: { value: "2027-01-20T18:30" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Save schedule" }));

    expect(rescheduleMatch).toHaveBeenCalledWith(18, expect.objectContaining({
      kickoffAt: "2027-01-20T15:30:00.000Z",
    }));
    expect((await screen.findByRole("status")).textContent).toMatch(/rescheduled/i);
  });

  it("cancels without offering a hard-delete action", async () => {
    cancelMatch.mockResolvedValue({ ...scheduledDraft, matchStatus: "CANCELLED" });
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Cancel match" }));

    expect(cancelMatch).toHaveBeenCalledWith(18);
    expect((await screen.findByRole("status")).textContent).toMatch(/refunds are not automatic/i);
    expect(screen.queryByRole("button", { name: /delete/i })).toBeNull();
  });
});
