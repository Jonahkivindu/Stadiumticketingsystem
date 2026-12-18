// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("../../services/admin.js", () => ({
  configureTicketPrice: vi.fn(),
  getMatchPrices: vi.fn(),
  getMatches: vi.fn(),
  getTicketClasses: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({ usePageTitle: vi.fn() }));

import {
  configureTicketPrice,
  getMatchPrices,
  getMatches,
  getTicketClasses,
} from "../../services/admin.js";
import AdminPricingPage from "./AdminPricingPage.jsx";

const classes = [
  { ticketClassId: 1, name: "VVIP", capacity: 100, active: true },
  { ticketClassId: 2, name: "VIP", capacity: 200, active: true },
  { ticketClassId: 3, name: "Premium", capacity: 300, active: true },
  { ticketClassId: 4, name: "Regular", capacity: 400, active: true },
];

const matches = [
  { id: 21, title: "Published Final", matchStatus: "SCHEDULED", publicationStatus: "PUBLISHED" },
  { id: 22, title: "Draft Final", matchStatus: "SCHEDULED", publicationStatus: "DRAFT" },
  { id: 23, title: "Unpublished Final", matchStatus: "SCHEDULED", publicationStatus: "UNPUBLISHED" },
  { id: 24, title: "Cancelled Final", matchStatus: "CANCELLED", publicationStatus: "PUBLISHED" },
  { id: 25, title: "Second Published Final", matchStatus: "SCHEDULED", publicationStatus: "PUBLISHED" },
];

const publishedPrices = [
  { matchId: 21, ticketClassId: 1, ticketClass: "VVIP", price: "15000.00", currency: "KES" },
  { matchId: 21, ticketClassId: 2, ticketClass: "VIP", price: "9000.00", currency: "KES" },
  { matchId: 21, ticketClassId: 3, ticketClass: "Premium", price: "5000.00", currency: "KES" },
  { matchId: 21, ticketClassId: 4, ticketClass: "Regular", price: "1500.00", currency: "KES" },
];

const secondMatchPrices = [
  { matchId: 25, ticketClassId: 1, ticketClass: "VVIP", price: "8000.00", currency: "KES" },
];

function renderPage() {
  return render(<AdminPricingPage />);
}

beforeEach(() => {
  vi.clearAllMocks();
  getTicketClasses.mockResolvedValue(classes);
  getMatches.mockResolvedValue(matches);
  getMatchPrices.mockImplementation(async (id) =>
    String(id) === "25" ? secondMatchPrices : publishedPrices,
  );
  configureTicketPrice.mockImplementation(async (matchId, ticketClassId, price) => ({
    matchId: Number(matchId),
    ticketClassId,
    ticketClass: classes.find((item) => item.ticketClassId === ticketClassId).name,
    price: price.ticketPrice,
    currency: "KES",
  }));
});

afterEach(() => {
  cleanup();
});

describe("admin ticket pricing", () => {
  it("shows loading while match and ticket-class data is pending", () => {
    getTicketClasses.mockReturnValue(new Promise(() => {}));
    getMatches.mockReturnValue(new Promise(() => {}));
    renderPage();

    expect(screen.getByText("Loading ticket pricing")).toBeTruthy();
  });

  it("loads real prices for all four ticket classes on a published scheduled match", async () => {
    renderPage();

    await screen.findByLabelText("Price in KES for VVIP");
    await waitFor(() => {
      expect(screen.getByLabelText("Price in KES for VVIP").value).toBe("15000.00");
    });
    expect(screen.getByLabelText("Price in KES for VIP").value).toBe("9000.00");
    expect(screen.getByLabelText("Price in KES for Premium").value).toBe("5000.00");
    expect(screen.getByLabelText("Price in KES for Regular").value).toBe("1500.00");
    expect(getMatchPrices).toHaveBeenCalledWith(
      "21",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.getByText("SCHEDULED · PUBLISHED")).toBeTruthy();
  });

  it("replaces form values when a different published match is selected", async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByLabelText("Price in KES for VVIP").value).toBe("15000.00");
    });
    fireEvent.change(screen.getByLabelText("Select match for pricing"), {
      target: { value: "25" },
    });

    await waitFor(() => {
      expect(screen.getByLabelText("Price in KES for VVIP").value).toBe("8000.00");
    });
    expect(getMatchPrices).toHaveBeenCalledWith(
      "25",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.getByRole("option", { name: /Second Published Final/ })).toBeTruthy();
  });

  it("updates a published class price and reflects the upsert response", async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByLabelText("Price in KES for VIP").value).toBe("9000.00");
    });
    fireEvent.change(screen.getByLabelText("Price in KES for VIP"), {
      target: { value: "9250.00" },
    });
    fireEvent.submit(screen.getByRole("form", { name: "Set price for VIP" }));

    expect(await screen.findByText(/VIP price saved for Published Final\./)).toBeTruthy();
    expect(configureTicketPrice).toHaveBeenCalledWith("21", 2, {
      ticketPrice: "9250.00",
    });
    expect(screen.getByLabelText("Price in KES for VIP").value).toBe("9250.00");
  });

  it.each([
    ["22", "Draft Final"],
    ["23", "Unpublished Final"],
    ["24", "Cancelled Final"],
  ])("does not call the published-price endpoint for %s", async (selectedId, title) => {
    renderPage();
    await screen.findByLabelText("Price in KES for VVIP");
    fireEvent.change(screen.getByLabelText("Select match for pricing"), {
      target: { value: selectedId },
    });

    expect(await screen.findByText("Existing prices cannot be read for this match state.")).toBeTruthy();
    expect(screen.getByLabelText("Price in KES for VVIP").value).toBe("");
    expect(getMatchPrices).not.toHaveBeenCalledWith(
      selectedId,
      expect.anything(),
    );
    expect(screen.getByRole("option", { name: new RegExp(title) })).toBeTruthy();
  });

  it("creates or replaces a draft match price through the existing upsert", async () => {
    renderPage();
    await screen.findByLabelText("Price in KES for VVIP");
    fireEvent.change(screen.getByLabelText("Select match for pricing"), {
      target: { value: "22" },
    });
    await screen.findByText("Existing prices cannot be read for this match state.");

    fireEvent.change(screen.getByLabelText("Price in KES for VVIP"), {
      target: { value: "6500.00" },
    });
    fireEvent.submit(screen.getByRole("form", { name: "Set price for VVIP" }));

    expect(await screen.findByText(/VVIP price saved for Draft Final\./)).toBeTruthy();
    expect(configureTicketPrice).toHaveBeenCalledWith("22", 1, {
      ticketPrice: "6500.00",
    });
    expect(screen.getByLabelText("Price in KES for VVIP").value).toBe("6500.00");
  });

  it.each(["0", "12.345"])("rejects invalid KES amounts before submission: %s", async (invalidPrice) => {
    renderPage();
    await screen.findByLabelText("Price in KES for VIP");
    fireEvent.change(screen.getByLabelText("Price in KES for VIP"), {
      target: { value: invalidPrice },
    });
    fireEvent.submit(screen.getByRole("form", { name: "Set price for VIP" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Enter a positive KES price with no more than two decimal places.",
    );
    expect(configureTicketPrice).not.toHaveBeenCalled();
  });

  it("shows a clear upsert API error without reporting success", async () => {
    configureTicketPrice.mockRejectedValueOnce(new Error("Price update rejected."));
    renderPage();
    await screen.findByLabelText("Price in KES for VVIP");
    fireEvent.change(screen.getByLabelText("Price in KES for VVIP"), {
      target: { value: "16000.00" },
    });
    fireEvent.submit(screen.getByRole("form", { name: "Set price for VVIP" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Price update rejected.");
    expect(screen.queryByText(/VVIP price saved/)).toBeNull();
  });

  it("shows price-read errors and lets staff retry without reusing stale values", async () => {
    getMatchPrices
      .mockRejectedValueOnce(new Error("Pricing service unavailable."))
      .mockResolvedValueOnce(publishedPrices);
    renderPage();

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Pricing service unavailable.",
    );
    expect(screen.getByLabelText("Price in KES for VVIP").value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Retry price load" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Price in KES for VVIP").value).toBe("15000.00");
    });
  });

  it("displays an empty state when the admin match list has no matches", async () => {
    getMatches.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText("No matches are available for ticket pricing.")).toBeTruthy();
    expect(getMatchPrices).not.toHaveBeenCalled();
  });
});
