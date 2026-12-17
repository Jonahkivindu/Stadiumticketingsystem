// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../services/wallet.js", () => ({
  getCustomerWalletSummary: vi.fn(),
  getCustomerWalletTransactions: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({
  usePageTitle: vi.fn(),
}));

import { getCustomerWalletSummary, getCustomerWalletTransactions } from "../../services/wallet.js";
import WalletPage from "./WalletPage.jsx";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("customer ticket wallet", () => {
  it("shows wallet balances separately from loyalty", async () => {
    getCustomerWalletSummary.mockResolvedValue({
      walletId: 12,
      availableCredits: 750,
      reservedCredits: 100,
      currency: "KES",
    });
    getCustomerWalletTransactions.mockResolvedValue([
      {
        transactionId: 4,
        transactionType: "ROLLOVER",
        amount: 750,
        description: "Credit received from eligible unused ticket rollover.",
        createdAt: "2026-11-20T10:00:00Z",
        expiresAt: "2027-01-20T10:00:00Z",
      },
    ]);

    render(<MemoryRouter><WalletPage /></MemoryRouter>);

    expect(await screen.findByText("ROLLOVER")).toBeTruthy();
    expect(screen.getByText(/Wallet credit can only be used/i)).toBeTruthy();
  });

  it("shows a real empty transaction state", async () => {
    getCustomerWalletSummary.mockResolvedValue({
      availableCredits: 0,
      reservedCredits: 0,
      currency: "KES",
    });
    getCustomerWalletTransactions.mockResolvedValue([]);
    render(<MemoryRouter><WalletPage /></MemoryRouter>);

    expect(await screen.findByText("No wallet transactions have been recorded.")).toBeTruthy();
  });
});
