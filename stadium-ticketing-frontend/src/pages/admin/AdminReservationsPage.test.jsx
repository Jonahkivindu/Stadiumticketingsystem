// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("../../services/adminOperations.js", () => ({
  reservations: { list: vi.fn() },
}));

import { reservations } from "../../services/adminOperations.js";
import AdminReservationsPage from "./AdminReservationsPage.jsx";

const records = [
  {
    reservationId: 101,
    reference: "RES-ALPHA",
    status: "HELD",
    expiresAt: "2026-12-18T18:35:00Z",
    originalPrice: 2500,
    discountAmount: 300,
    finalPrice: 2200,
    customerId: 7001,
    customerName: "Ada Example",
    matchId: 11,
    matchTitle: "City Derby",
    seatCode: "A-01-01",
  },
  {
    reservationId: 102,
    reference: "RES-BRAVO",
    status: "PAYMENT_PENDING",
    expiresAt: "2026-12-19T10:00:00Z",
    originalPrice: 5000,
    discountAmount: 0,
    finalPrice: 5000,
    customerId: 7002,
    customerName: "Ben Example",
    matchId: 12,
    matchTitle: "Cup Final",
    seatCode: "B-02-02",
  },
  {
    reservationId: 103,
    reference: "RES-CHARLIE",
    status: "CONFIRMED",
    expiresAt: "2026-12-18T18:35:00Z",
    originalPrice: 1500,
    discountAmount: 0,
    finalPrice: 1500,
    customerId: 7003,
    customerName: "Cara Example",
    matchId: 11,
    matchTitle: "City Derby",
    seatCode: "C-03-03",
  },
  {
    reservationId: 104,
    reference: "RES-DELTA",
    status: "EXPIRED",
    expiresAt: "2026-12-17T18:35:00Z",
    originalPrice: 1200,
    discountAmount: 0,
    finalPrice: 1200,
    customerId: 7004,
    customerName: "Dan Example",
    matchId: 11,
    matchTitle: "City Derby",
    seatCode: "D-04-04",
  },
  {
    reservationId: 105,
    reference: "RES-ECHO",
    status: "CANCELLED",
    expiresAt: "2026-12-17T19:00:00Z",
    originalPrice: 1000,
    discountAmount: 0,
    finalPrice: 1000,
    customerId: 7005,
    customerName: "Eli Example",
    matchId: 12,
    matchTitle: "Cup Final",
    seatCode: "E-05-05",
  },
];

function renderPage() {
  return render(<AdminReservationsPage />);
}

beforeEach(() => {
  vi.clearAllMocks();
  reservations.list.mockResolvedValue(records);
});

afterEach(() => cleanup());

describe("admin reservations", () => {
  it("lists actual customer, match, seat, amount, status and expiry fields", async () => {
    renderPage();

    expect(await screen.findByText("RES-ALPHA")).toBeTruthy();
    const row = screen.getByRole("row", { name: /RES-ALPHA/ });
    expect(within(row).getByText("Ada Example")).toBeTruthy();
    expect(within(row).getByText("City Derby")).toBeTruthy();
    expect(within(row).getByText("A-01-01")).toBeTruthy();
    expect(screen.getByText("KES 2,200.00")).toBeTruthy();
    expect(within(row).getByText("Held")).toBeTruthy();
    expect(screen.getAllByText("Payment status not returned")).toHaveLength(records.length);
    expect(reservations.list).toHaveBeenCalledWith(
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.queryByText("7001")).toBeNull();
  });

  it("searches by reservation reference and customer without exposing customer IDs", async () => {
    renderPage();
    await screen.findByText("RES-ALPHA");

    fireEvent.change(screen.getByLabelText("Reservation reference"), {
      target: { value: "bravo" },
    });
    expect(await screen.findByText("RES-BRAVO")).toBeTruthy();
    expect(screen.queryByText("RES-ALPHA")).toBeNull();

    fireEvent.change(screen.getByLabelText("Reservation reference"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Customer"), { target: { value: "cara example" } });
    expect(await screen.findByText("RES-CHARLIE")).toBeTruthy();
    expect(screen.queryByText("RES-BRAVO")).toBeNull();
  });

  it("filters by match and expiry date using the returned expiry timestamp", async () => {
    renderPage();
    await screen.findByText("RES-ALPHA");

    fireEvent.change(screen.getByLabelText("Match"), { target: { value: "12" } });
    fireEvent.change(screen.getByLabelText("Expiry date"), {
      target: { value: "2026-12-19" },
    });

    expect(await screen.findByText("RES-BRAVO")).toBeTruthy();
    expect(screen.queryByText("RES-ECHO")).toBeNull();
    expect(screen.getByText(/expiry date/)).toBeTruthy();
  });

  it("renders held, payment-pending, confirmed, expired and cancelled reservation states distinctly", async () => {
    renderPage();
    await screen.findByText("RES-ALPHA");

    for (const [reference, status] of [
      ["RES-ALPHA", "Held"],
      ["RES-BRAVO", "Payment pending"],
      ["RES-CHARLIE", "Confirmed"],
      ["RES-DELTA", "Expired"],
      ["RES-ECHO", "Cancelled"],
    ]) {
      expect(
        within(screen.getByRole("row", { name: new RegExp(reference) })).getByText(status),
      ).toBeTruthy();
    }

    expect(screen.getAllByText("Payment status not returned")).toHaveLength(records.length);
    fireEvent.change(screen.getByLabelText("Reservation status"), {
      target: { value: "PAYMENT_PENDING" },
    });
    expect(screen.getByText("RES-BRAVO")).toBeTruthy();
    expect(screen.queryByText("RES-ALPHA")).toBeNull();
  });

  it("opens a read-only detail view with backend totals and available timestamps", async () => {
    renderPage();
    await screen.findByText("RES-ALPHA");

    const row = screen.getByRole("row", { name: /RES-ALPHA/ });
    fireEvent.click(within(row).getByRole("button", { name: "View reservation RES-ALPHA" }));

    const details = await screen.findByRole("region", { name: "Reservation details RES-ALPHA" });
    expect(within(details).getByText("KES 2,500.00")).toBeTruthy();
    expect(within(details).getByText("KES 300.00")).toBeTruthy();
    expect(within(details).getByText("KES 2,200.00")).toBeTruthy();
    expect(within(details).getByText("Ticket class not returned by the reservations endpoint")).toBeTruthy();
    expect(within(details).getByText("Payment status not returned by the reservations endpoint")).toBeTruthy();
    expect(within(details).getByText(/Hold expires/)).toBeTruthy();
    expect(within(details).getByText(/This is a read-only view/)).toBeTruthy();
  });

  it("shows loading, empty and API error states", async () => {
    reservations.list.mockReturnValueOnce(new Promise(() => {}));
    const pending = renderPage();
    expect(screen.getByText("Loading reservations")).toBeTruthy();
    pending.unmount();

    reservations.list.mockResolvedValueOnce([]);
    renderPage();
    expect(await screen.findByText("No reservations have been returned.")).toBeTruthy();
    cleanup();

    reservations.list.mockRejectedValueOnce(new Error("Reservation API unavailable"));
    renderPage();
    expect(await screen.findByText("Reservations unavailable")).toBeTruthy();
    expect(screen.getByText("Reservation API unavailable")).toBeTruthy();
  });

  it("shows a clear error for unexpected API response shapes", async () => {
    reservations.list.mockResolvedValueOnce({ content: records });
    renderPage();

    expect(await screen.findByText("Reservations unavailable")).toBeTruthy();
    expect(screen.getByText("The reservations service returned an unexpected response.")).toBeTruthy();
  });
});
