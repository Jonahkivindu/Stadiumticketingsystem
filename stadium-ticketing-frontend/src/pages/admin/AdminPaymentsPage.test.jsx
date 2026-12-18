// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("../../services/adminOperations.js", () => ({
  payments: {
    list: vi.fn(),
    unresolved: vi.fn(),
    reconcile: vi.fn(),
  },
}));

import { payments } from "../../services/adminOperations.js";
import AdminPaymentsPage from "./AdminPaymentsPage.jsx";

const paymentRecords = [
  {
    paymentId: 301,
    reference: "PAY-ALPHA",
    status: "PENDING",
    method: "MPESA",
    amount: 2500,
    walletAmount: 0,
    pointsUsed: 0,
    pointsValue: 0,
    mpesaAmount: 2500,
    receiptNumber: null,
    checkoutRequestId: "ws_CO_alpha",
    failureReason: null,
    createdAt: "2026-12-18T17:10:00Z",
    customerName: "Amina Example",
    matchTitle: "City Final",
  },
  {
    paymentId: 302,
    reference: "PAY-BRAVO",
    status: "PENDING",
    method: "COMBINED",
    amount: 1200,
    walletAmount: 300,
    pointsUsed: 100,
    pointsValue: 200,
    mpesaAmount: 700,
    receiptNumber: null,
    checkoutRequestId: null,
    failureReason: "No provider checkout reference was recorded",
    createdAt: "2026-12-17T17:10:00Z",
    customerName: "Biko Example",
    matchTitle: "Cup Semi-final",
  },
  {
    paymentId: 303,
    reference: "PAY-CHARLIE",
    status: "SUCCESSFUL",
    method: "MPESA",
    amount: 3200,
    walletAmount: 0,
    pointsUsed: 0,
    pointsValue: 0,
    mpesaAmount: 3200,
    receiptNumber: "QRS123ABC",
    checkoutRequestId: "ws_CO_charlie",
    failureReason: null,
    createdAt: "2026-12-16T17:10:00Z",
    customerName: "Caro Example",
    matchTitle: "City Final",
  },
  {
    paymentId: 304,
    reference: "PAY-DELTA",
    status: "FAILED",
    method: "WALLET",
    amount: 800,
    walletAmount: 800,
    pointsUsed: 0,
    pointsValue: 0,
    mpesaAmount: 0,
    receiptNumber: null,
    checkoutRequestId: null,
    failureReason: "Payment failed",
    createdAt: "2026-12-15T17:10:00Z",
    customerName: "Dani Example",
    matchTitle: "Cup Semi-final",
  },
];

const unresolvedRecords = [
  {
    paymentId: 302,
    reference: "PAY-BRAVO",
    status: "PENDING",
    method: "COMBINED",
    amount: 1200,
    mpesaAmount: 700,
    merchantRequestId: "merchant-302",
    checkoutRequestId: null,
    receiptNumber: null,
    callbackReceivedAt: "2026-12-17T17:12:00Z",
    lastReconciliationAttemptAt: "2026-12-17T17:15:00Z",
    failureReason: "No provider checkout reference was recorded",
    createdAt: "2026-12-17T17:10:00Z",
    history: [],
  },
];

function renderPage() {
  return render(<AdminPaymentsPage />);
}

beforeEach(() => {
  vi.clearAllMocks();
  payments.list.mockResolvedValue(paymentRecords);
  payments.unresolved.mockResolvedValue(unresolvedRecords);
});

afterEach(() => cleanup());

describe("admin payments", () => {
  it("maps real payment fields and keeps payment status separate from reservation status", async () => {
    renderPage();
    expect(await screen.findByText("PAY-ALPHA")).toBeTruthy();

    const row = screen.getByRole("row", { name: /PAY-ALPHA/ });
    expect(within(row).getByText("Amina Example")).toBeTruthy();
    expect(within(row).getByText("City Final")).toBeTruthy();
    expect(within(row).getByText("M-Pesa")).toBeTruthy();
    expect(within(row).getByText("Pending")).toBeTruthy();
    expect(within(row).getAllByText("2,500.00")).toHaveLength(2);
    expect(within(row).getByText("Currency not returned")).toBeTruthy();
    expect(screen.getByText(/reservation status and reservation references are not included/i)).toBeTruthy();
    expect(
      within(screen.getByRole("row", { name: /PAY-CHARLIE/ })).getByText("Successful"),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("row", { name: /PAY-DELTA/ })).getByText("Failed"),
    ).toBeTruthy();
    expect(screen.getByText(/at most 1,000 newest records; no server pagination/)).toBeTruthy();
    expect(payments.list).toHaveBeenCalledWith(
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(payments.unresolved).toHaveBeenCalledWith(
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(payments.reconcile).not.toHaveBeenCalled();
  });

  it("shows provider references, timestamps, amounts and missing fields in a read-only detail view", async () => {
    renderPage();
    await screen.findByText("PAY-ALPHA");
    const row = screen.getByRole("row", { name: /PAY-ALPHA/ });
    fireEvent.click(within(row).getByRole("button", { name: "View payment PAY-ALPHA" }));

    const details = await screen.findByRole("region", { name: "Payment details PAY-ALPHA" });
    expect(within(details).getByText("ws_CO_alpha")).toBeTruthy();
    expect(within(details).getByText("Reservation reference not returned by the payments endpoint")).toBeTruthy();
    expect(within(details).getByText("Currency not returned by the payments endpoint")).toBeTruthy();
    expect(within(details).getAllByText("2,500.00")).toHaveLength(2);
    expect(within(details).getByText("Pending")).toBeTruthy();
    expect(within(details).getByText("Reservation status not returned by the payments endpoint")).toBeTruthy();
    expect(within(details).getByText(/Created/)).toBeTruthy();
  });

  it("uses unresolved-read fields for missing provider metadata without exposing audit history", async () => {
    renderPage();
    await screen.findByText("PAY-BRAVO");
    const row = screen.getByRole("row", { name: /PAY-BRAVO/ });
    fireEvent.click(within(row).getByRole("button", { name: "View payment PAY-BRAVO" }));

    const details = await screen.findByRole("region", { name: "Payment details PAY-BRAVO" });
    expect(within(details).getByText("merchant-302")).toBeTruthy();
    expect(within(details).getByText("17 Dec 2026, 20:12")).toBeTruthy();
    expect(within(details).getByText("17 Dec 2026, 20:15")).toBeTruthy();
    expect(within(details).getByText("No provider checkout reference was recorded")).toBeTruthy();
    expect(within(details).queryByText("history")).toBeNull();
  });

  it("searches payment reference, customer and provider references", async () => {
    renderPage();
    await screen.findByText("PAY-ALPHA");

    const search = screen.getByLabelText("Search payments");
    fireEvent.change(search, { target: { value: "biko example" } });
    expect(await screen.findByText("PAY-BRAVO")).toBeTruthy();
    expect(screen.queryByText("PAY-ALPHA")).toBeNull();

    fireEvent.change(search, { target: { value: "QRS123ABC" } });
    expect(await screen.findByText("PAY-CHARLIE")).toBeTruthy();
    expect(screen.queryByText("PAY-BRAVO")).toBeNull();
  });

  it("filters by payment status, method and payment creation date", async () => {
    renderPage();
    await screen.findByText("PAY-ALPHA");

    fireEvent.change(screen.getByLabelText("Payment status"), {
      target: { value: "PENDING" },
    });
    fireEvent.change(screen.getByLabelText("Payment method"), {
      target: { value: "COMBINED" },
    });
    fireEvent.change(screen.getByLabelText("Created date"), {
      target: { value: "2026-12-17" },
    });

    expect(await screen.findByText("PAY-BRAVO")).toBeTruthy();
    expect(screen.queryByText("PAY-ALPHA")).toBeNull();
    expect(screen.queryByText("PAY-CHARLIE")).toBeNull();
  });

  it("labels unresolved pending payments and never offers provider reconciliation without a checkout ID", async () => {
    renderPage();
    await screen.findByText("PAY-BRAVO");

    const row = screen.getByRole("row", { name: /PAY-BRAVO/ });
    expect(within(row).getByText(/manual review required/i)).toBeTruthy();
    expect(within(row).queryByRole("button", { name: /query.*status/i })).toBeNull();
    expect(payments.reconcile).not.toHaveBeenCalled();
  });

  it("requires explicit confirmation before reconciliation and allows cancelling without a request", async () => {
    renderPage();
    await screen.findByText("PAY-ALPHA");

    const row = screen.getByRole("row", { name: /PAY-ALPHA/ });
    fireEvent.click(within(row).getByRole("button", { name: "Query M-Pesa status for PAY-ALPHA" }));
    expect(await screen.findByRole("dialog", { name: "Confirm M-Pesa status query" })).toBeTruthy();
    expect(screen.getByText(/sends a status query to M-Pesa Daraja/)).toBeTruthy();
    expect(screen.getByText(/may change the payment status/)).toBeTruthy();
    expect(payments.reconcile).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancel query" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(payments.reconcile).not.toHaveBeenCalled();
  });

  it("shows loading, empty and API error states", async () => {
    payments.list.mockReturnValueOnce(new Promise(() => {}));
    const pending = renderPage();
    expect(screen.getByText("Loading payments")).toBeTruthy();
    pending.unmount();

    payments.list.mockResolvedValueOnce([]);
    payments.unresolved.mockResolvedValueOnce([]);
    renderPage();
    expect(await screen.findByText("No payment records have been returned.")).toBeTruthy();
    cleanup();

    payments.list.mockRejectedValueOnce(new Error("Payments API unavailable"));
    renderPage();
    expect(await screen.findByText("Payments unavailable")).toBeTruthy();
    expect(screen.getByText("Payments API unavailable")).toBeTruthy();
  });

  it("shows an explicit error for malformed payment data", async () => {
    payments.list.mockResolvedValueOnce({ content: paymentRecords });
    renderPage();

    expect(await screen.findByText("Payments unavailable")).toBeTruthy();
    expect(screen.getByText("The payments service returned an unexpected response.")).toBeTruthy();
  });
});
