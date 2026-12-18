// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("../../services/admin.js", () => ({
  getMatchInventory: vi.fn(),
  getSeats: vi.fn(),
  getSections: vi.fn(),
  getStadium: vi.fn(),
  getStands: vi.fn(),
  getTicketClasses: vi.fn(),
  updateSeatStatus: vi.fn(),
}));
vi.mock("../../services/matches.js", () => ({ getPublishedMatches: vi.fn() }));
vi.mock("../../hooks/usePageTitle.js", () => ({ usePageTitle: vi.fn() }));

import {
  getMatchInventory,
  getSeats,
  getSections,
  getStadium,
  getStands,
  getTicketClasses,
  updateSeatStatus,
} from "../../services/admin.js";
import { getPublishedMatches } from "../../services/matches.js";
import AdminSeatingPage from "./AdminSeatingPage.jsx";

const match = {
  id: 7,
  title: "City Cup Final",
  kickoffAt: "2100-01-15T17:00:00.000Z",
  salesOpenAt: "2020-01-01T00:00:00.000Z",
  salesCloseAt: "2099-12-31T23:59:00.000Z",
  matchStatus: "SCHEDULED",
  publicationStatus: "PUBLISHED",
};

const seats = [
  { seatId: 101, seatCode: "N-A-01", seatNumber: 1, status: "ACTIVE", rowLabel: "A", sectionId: 11, sectionName: "Section A", standName: "North Stand" },
  { seatId: 102, seatCode: "N-A-02", seatNumber: 2, status: "ACTIVE", rowLabel: "A", sectionId: 11, sectionName: "Section A", standName: "North Stand" },
  { seatId: 103, seatCode: "N-A-03", seatNumber: 3, status: "ACTIVE", rowLabel: "B", sectionId: 11, sectionName: "Section A", standName: "North Stand" },
  { seatId: 104, seatCode: "N-A-04", seatNumber: 4, status: "UNAVAILABLE", rowLabel: "B", sectionId: 11, sectionName: "Section A", standName: "North Stand" },
];

const matchInventory = [
  { seatId: 101, seatCode: "N-A-01", seatNumber: 1, status: "AVAILABLE", rowLabel: "A", sectionId: 11 },
  { seatId: 102, seatCode: "N-A-02", seatNumber: 2, status: "HELD", rowLabel: "A", sectionId: 11 },
  { seatId: 103, seatCode: "N-A-03", seatNumber: 3, status: "BOOKED", rowLabel: "B", sectionId: 11 },
  { seatId: 104, seatCode: "N-A-04", seatNumber: 4, status: "UNAVAILABLE", rowLabel: "B", sectionId: 11 },
];

function renderPage() {
  return render(<AdminSeatingPage />);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  getStadium.mockResolvedValue({
    stadiumName: "City Stadium",
    location: "Nairobi",
    totalCapacity: 10000,
  });
  getStands.mockResolvedValue([
    { standId: 1, name: "North Stand", code: "N", capacity: 1000, active: true, sectionCount: 1 },
  ]);
  getSections.mockResolvedValue([
    {
      sectionId: 11,
      name: "Section A",
      sectionNumber: "A",
      zone: "NORTH",
      capacity: 4,
      standId: 1,
      standName: "North Stand",
      ticketClassId: 2,
      ticketClass: "STANDARD",
    },
  ]);
  getSeats.mockResolvedValue(seats);
  getTicketClasses.mockResolvedValue([
    { ticketClassId: 2, name: "STANDARD", description: "Standard seating", capacity: 1000, active: true },
  ]);
  getPublishedMatches.mockResolvedValue([match]);
  getMatchInventory.mockResolvedValue(matchInventory);
  updateSeatStatus.mockImplementation(async (seatId, status) => ({ seatId, status }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("admin stadium and seats", () => {
  it("renders actual stadium, stand, section, row, seat and ticket-class fields", async () => {
    renderPage();

    expect(await screen.findByText("City Stadium · Nairobi · 10,000 capacity")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Stadium stands" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /North Stand/ })).toBeTruthy();
    expect(screen.getByText("Section A · Row A")).toBeTruthy();
    expect(screen.getByText("N-A-01")).toBeTruthy();
    expect(screen.getAllByText("STANDARD").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Enabled").length).toBeGreaterThan(0);
    expect(getStands).toHaveBeenCalled();
    expect(getTicketClasses).toHaveBeenCalled();
  });

  it("filters seats by the actual seat code", async () => {
    renderPage();
    await screen.findByText("N-A-01");

    fireEvent.change(screen.getByLabelText("Search seats"), {
      target: { value: "N-A-02" },
    });

    expect(screen.getByText("N-A-02")).toBeTruthy();
    expect(screen.queryByText("N-A-01")).toBeNull();
  });

  it("loads match-specific availability and blocks disabling held or booked seats", async () => {
    renderPage();
    await screen.findByText("N-A-01");
    fireEvent.change(screen.getByLabelText("Inventory view"), {
      target: { value: "7" },
    });

    await waitFor(() => {
      expect(
        screen.getAllByRole("status").some((element) =>
          element.textContent.includes("Showing match-specific inventory for"),
        ),
      ).toBe(true);
    });
    expect(getMatchInventory).toHaveBeenCalledWith("7", expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(screen.getByLabelText("N-A-02: Disable seat").disabled).toBe(true);
    expect(screen.getAllByText("Cannot disable: held or booked for this match.")).toHaveLength(2);
    expect(screen.getAllByText("Held").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Booked").length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText("Filter by seat status"), {
      target: { value: "BOOKED" },
    });
    expect(screen.getByText("N-A-03")).toBeTruthy();
    expect(screen.queryByText("N-A-02")).toBeNull();
  });

  it("updates physical seat status through the existing endpoint", async () => {
    renderPage();
    await screen.findByText("N-A-01");
    fireEvent.click(screen.getByRole("button", { name: "N-A-01: Disable seat" }));

    await waitFor(() => expect(updateSeatStatus).toHaveBeenCalledWith(101, "UNAVAILABLE"));
    expect(await screen.findByText("N-A-01 is now disabled.")).toBeTruthy();
  });

  it("reports the backend conflict without changing the displayed seat", async () => {
    updateSeatStatus.mockRejectedValue({
      status: 409,
      code: "SEAT_HAS_ACTIVE_RESERVATIONS",
      message: "SEAT_HAS_ACTIVE_RESERVATIONS",
    });
    renderPage();
    await screen.findByText("N-A-01");
    fireEvent.click(screen.getByRole("button", { name: "N-A-01: Disable seat" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "This seat is held or booked for one or more matches. It was not disabled.",
    );
    expect(screen.getByRole("button", { name: "N-A-01: Disable seat" })).toBeTruthy();
  });

  it("explains when match inventory is unavailable outside an open sales window", async () => {
    getPublishedMatches.mockResolvedValue([
      { ...match, salesOpenAt: "2099-12-01T00:00:00.000Z" },
    ]);
    renderPage();
    await screen.findByText("N-A-01");
    fireEvent.change(screen.getByLabelText("Inventory view"), {
      target: { value: "7" },
    });

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Match-specific inventory is available only while ticket sales are open.",
    );
    expect(getMatchInventory).not.toHaveBeenCalled();
  });
});
