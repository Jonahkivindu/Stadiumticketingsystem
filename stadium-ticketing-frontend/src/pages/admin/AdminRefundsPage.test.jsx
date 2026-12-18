// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("../../services/adminOperations.js", () => ({
  refunds: {
    list: vi.fn(),
    review: vi.fn(),
    approve: vi.fn(),
    reject: vi.fn(),
    resolve: vi.fn(),
    forCustomer: vi.fn(),
    requestForCustomer: vi.fn(),
  },
  customers: {
    search: vi.fn(),
  },
}));

vi.mock("../../context/AuthContext.jsx", () => ({
  useAuth: vi.fn(),
}));

import { useAuth } from "../../context/AuthContext.jsx";
import { customers, refunds } from "../../services/adminOperations.js";
import AdminRefundsPage from "./AdminRefundsPage.jsx";

const refundRecords = [
  {
    id: 501,
    paymentId: 209,
    ticketId: 77,
    customerId: 41,
    status: "REQUESTED",
    amount: 1250,
    walletAmountToReturn: 200,
    pointsToReturn: 50,
    reason: "Match cancelled",
    reviewNote: null,
    failureReason: null,
    providerTransactionId: null,
    requestedAt: "2026-12-17T10:00:00Z",
    reviewedAt: null,
    completedAt: null,
  },
  {
    id: 502,
    paymentId: 210,
    ticketId: 78,
    customerId: 42,
    status: "PROCESSING",
    amount: 600,
    walletAmountToReturn: 0,
    pointsToReturn: 0,
    reason: "Duplicate booking",
    reviewNote: "Approved by finance",
    failureReason: "Daraja reversal callback received; independent finance verification required",
    providerTransactionId: null,
    requestedAt: "2026-12-16T10:00:00Z",
    reviewedAt: "2026-12-16T11:00:00Z",
    completedAt: null,
  },
  {
    id: 503,
    paymentId: 211,
    ticketId: 79,
    customerId: 43,
    status: "FAILED",
    amount: 800,
    walletAmountToReturn: 0,
    pointsToReturn: 0,
    reason: "Seat unavailable",
    reviewNote: null,
    failureReason: "Daraja reversal timed out",
    providerTransactionId: null,
    requestedAt: "2026-12-15T10:00:00Z",
    reviewedAt: "2026-12-15T11:00:00Z",
    completedAt: null,
  },
  {
    id: 504,
    paymentId: 212,
    ticketId: 80,
    customerId: 44,
    status: "COMPLETED",
    amount: 0,
    walletAmountToReturn: 500,
    pointsToReturn: 20,
    reason: "Wallet-only purchase",
    reviewNote: "Approved by finance",
    failureReason: null,
    providerTransactionId: null,
    requestedAt: "2026-12-14T10:00:00Z",
    reviewedAt: "2026-12-14T11:00:00Z",
    completedAt: "2026-12-14T11:01:00Z",
  },
  {
    id: 505,
    paymentId: 213,
    ticketId: null,
    customerId: 45,
    status: "REJECTED",
    amount: 200,
    walletAmountToReturn: 0,
    pointsToReturn: 0,
    reason: "Outside policy",
    reviewNote: "Insufficient evidence",
    failureReason: null,
    providerTransactionId: null,
    requestedAt: "2026-12-13T10:00:00Z",
    reviewedAt: "2026-12-13T11:00:00Z",
    completedAt: null,
  },
];

const customerRecord = {
  id: 41,
  fullName: "Amina Example",
  email: "amina@example.test",
  phoneNumber: "+254700000041",
};

function renderPage(role = "FINANCE_OFFICER") {
  useAuth.mockReturnValue({ user: { roles: [role] }, isAuthenticated: true });
  return render(<AdminRefundsPage />);
}

beforeEach(() => {
  vi.clearAllMocks();
  refunds.list.mockResolvedValue(refundRecords);
  refunds.review.mockResolvedValue({
    refundId: 502,
    paymentId: 210,
    ticketId: 78,
    status: "PROCESSING",
    amount: 600,
    walletAmountToReturn: 0,
    pointsToReturn: 0,
    reason: "Duplicate booking",
    reviewNote: "Approved by finance",
    failureReason: "Callback received",
    providerConversationId: "conversation-502",
    originatorConversationId: "originator-502",
    providerTransactionId: null,
    callbackStatus: "RECEIVED",
    requestedAt: "2026-12-16T10:00:00Z",
    reviewedAt: "2026-12-16T11:00:00Z",
    completedAt: null,
    history: [
      {
        auditId: 900,
        action: "REFUND_CALLBACK_RECEIVED",
        actorUserId: null,
        description: "Callback received",
        createdAt: "2026-12-16T12:00:00Z",
      },
    ],
  });
  refunds.approve.mockResolvedValue({ id: 501, status: "PROCESSING" });
  refunds.reject.mockResolvedValue({ id: 501, status: "REJECTED" });
  refunds.resolve.mockResolvedValue({ refundId: 502, status: "COMPLETED" });
  refunds.forCustomer.mockResolvedValue([refundRecords[0]]);
  refunds.requestForCustomer.mockResolvedValue({
    ...refundRecords[0],
    id: 506,
    status: "REQUESTED",
    reason: "Customer says match was cancelled",
  });
  customers.search.mockResolvedValue([customerRecord]);
});

afterEach(() => cleanup());

describe("admin refunds page", () => {
  it("shows loading state while the finance refund list is pending", () => {
    refunds.list.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByRole("status").textContent).toContain("Loading refunds");
  });

  it("renders backend refund fields and labels unavailable references honestly", async () => {
    renderPage();

    const row = await screen.findByRole("row", { name: /501/ });
    expect(within(row).getByText("REQUESTED")).toBeTruthy();
    expect(within(row).getByText("209")).toBeTruthy();
    expect(within(row).getByText("41")).toBeTruthy();
    expect(within(row).getByText("Match cancelled")).toBeTruthy();
    expect(within(row).getByText("Currency not returned")).toBeTruthy();
    expect(screen.getByText(/customer names and payment or reservation reference strings are not returned/i)).toBeTruthy();
    expect(within(screen.getByRole("row", { name: /502/ })).getByText("PROCESSING")).toBeTruthy();
    expect(within(screen.getByRole("row", { name: /504/ })).getByText("COMPLETED")).toBeTruthy();
    expect(within(screen.getByRole("row", { name: /503/ })).getByText("FAILED")).toBeTruthy();
    expect(within(screen.getByRole("row", { name: /505/ })).getByText("REJECTED")).toBeTruthy();
  });

  it("searches on returned fields and filters by a backend-supported status", async () => {
    renderPage();
    await screen.findByRole("row", { name: /501/ });

    fireEvent.change(screen.getByRole("textbox", { name: "Search refunds" }), {
      target: { value: "210" },
    });
    expect(screen.getByRole("row", { name: /502/ })).toBeTruthy();
    expect(screen.queryByRole("row", { name: /501/ })).toBeNull();

    fireEvent.change(screen.getByRole("combobox", { name: "Refund status" }), {
      target: { value: "PROCESSING" },
    });
    expect(screen.getByRole("row", { name: /502/ })).toBeTruthy();
    expect(screen.queryByRole("row", { name: /503/ })).toBeNull();
  });

  it("shows an empty state when there are no refund records", async () => {
    refunds.list.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText("No refunds have been returned.")).toBeTruthy();
  });

  it("shows a retryable list error", async () => {
    refunds.list
      .mockRejectedValueOnce(new Error("Refund service unavailable"))
      .mockResolvedValueOnce(refundRecords);
    renderPage();

    expect((await screen.findByRole("alert")).textContent).toContain("Refund service unavailable");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("row", { name: /501/ })).toBeTruthy();
  });

  it.each(["FINANCE_OFFICER", "SUPER_ADMIN"])(
    "allows %s to use the finance review actions",
    async (role) => {
      renderPage(role);
      expect(await screen.findByRole("button", { name: /approve and submit reversal for refund 501/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /reject refund 501/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /manual resolution for refund 502/i })).toBeTruthy();
    },
  );

  it("lets customer support search, submit and track scoped requests without finance actions", async () => {
    renderPage("CUSTOMER_SUPPORT");

    expect(screen.queryByRole("button", { name: /approve and submit/i })).toBeNull();
    expect(refunds.list).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox", { name: "Find customer" }), {
      target: { value: "amina@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search customers" }));

    fireEvent.click(await screen.findByRole("button", { name: "View refunds for Amina Example" }));
    expect(await screen.findByText("Match cancelled")).toBeTruthy();
    expect(refunds.forCustomer).toHaveBeenCalledWith(41, expect.objectContaining({ signal: expect.anything() }));

    fireEvent.change(screen.getByRole("textbox", { name: "Payment ID" }), {
      target: { value: "209" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Refund reason" }), {
      target: { value: "Customer says match was cancelled" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review refund request" }));
    expect(screen.getByText(/does not submit an M-Pesa reversal or issue money/i)).toBeTruthy();
    expect(refunds.requestForCustomer).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirm refund request" }));
    expect(await screen.findByText("Refund request submitted for Amina Example.")).toBeTruthy();
    expect(refunds.requestForCustomer).toHaveBeenCalledWith(
      41,
      "209",
      "Customer says match was cancelled",
    );
    expect(refunds.approve).not.toHaveBeenCalled();
    expect(refunds.reject).not.toHaveBeenCalled();
    expect(refunds.resolve).not.toHaveBeenCalled();
  });

  it("requires a valid payment ID and reason before customer support can submit", async () => {
    renderPage("CUSTOMER_SUPPORT");
    fireEvent.change(screen.getByRole("textbox", { name: "Find customer" }), {
      target: { value: "amina@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search customers" }));
    fireEvent.click(await screen.findByRole("button", { name: "View refunds for Amina Example" }));

    fireEvent.change(screen.getByRole("textbox", { name: "Payment ID" }), {
      target: { value: "-1" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Refund reason" }), {
      target: { value: " " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review refund request" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(refunds.requestForCustomer).not.toHaveBeenCalled();
  });

  it("requires confirmation before submitting a provider reversal and prevents duplicate approval", async () => {
    let finishApproval;
    refunds.approve.mockReturnValue(new Promise((resolve) => { finishApproval = resolve; }));
    renderPage();
    await screen.findByRole("row", { name: /501/ });

    fireEvent.click(screen.getByRole("button", { name: /approve and submit reversal for refund 501/i }));
    expect(screen.getByText(/immediately submits an M-Pesa reversal request/i)).toBeTruthy();
    expect(refunds.approve).not.toHaveBeenCalled();

    const confirmButton = screen.getByRole("button", { name: "Confirm and submit reversal" });
    fireEvent.click(confirmButton);
    fireEvent.click(confirmButton);
    expect(refunds.approve).toHaveBeenCalledTimes(1);

    finishApproval({ id: 501, status: "PROCESSING" });
    expect(await screen.findByText(/refund 501 is now PROCESSING/i)).toBeTruthy();
  });

  it("requires a rejection reason and explicit confirmation", async () => {
    renderPage();
    await screen.findByRole("row", { name: /501/ });
    fireEvent.click(screen.getByRole("button", { name: /reject refund 501/i }));

    fireEvent.change(screen.getByRole("textbox", { name: "Rejection reason" }), {
      target: { value: "Evidence does not support a refund" },
    });
    expect(refunds.reject).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm rejection" }));

    expect(await screen.findByText("Refund 501 rejected.")).toBeTruthy();
    expect(refunds.reject).toHaveBeenCalledWith(501, "Evidence does not support a refund");
  });

  it("requires independent evidence and explicit confirmation for manual completion", async () => {
    renderPage();
    await screen.findByRole("row", { name: /502/ });
    fireEvent.click(screen.getByRole("button", { name: /manual resolution for refund 502/i }));

    fireEvent.change(screen.getByRole("combobox", { name: "Manual resolution outcome" }), {
      target: { value: "CONFIRMED_COMPLETED" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Resolution note" }), {
      target: { value: "Verified against independent finance statement" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Evidence reference" }), {
      target: { value: "FIN-CASE-502" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Provider transaction ID" }), {
      target: { value: "MPESA-502" },
    });
    expect(refunds.resolve).not.toHaveBeenCalled();
    expect(screen.getByText(/completion credits wallet balances and reverses loyalty points/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Confirm manual resolution" }));

    expect(await screen.findByText("Manual resolution recorded for refund 502. Current status: COMPLETED.")).toBeTruthy();
    expect(refunds.resolve).toHaveBeenCalledWith(502, {
      resolution: "CONFIRMED_COMPLETED",
      note: "Verified against independent finance statement",
      evidenceReference: "FIN-CASE-502",
      providerTransactionId: "MPESA-502",
    });
  });

  it("loads the existing refund review details without invoking a financial action", async () => {
    renderPage();
    await screen.findByRole("row", { name: /502/ });

    fireEvent.click(screen.getByRole("button", { name: "View details for refund 502" }));
    expect(await screen.findByText("conversation-502")).toBeTruthy();
    expect(
      within(screen.getByRole("region", { name: "Details for refund 502" }))
        .getByText("Callback received", { selector: "dd" }),
    ).toBeTruthy();
    expect(refunds.review).toHaveBeenCalledWith(502, expect.objectContaining({ signal: expect.anything() }));
    expect(refunds.approve).not.toHaveBeenCalled();
  });
});
