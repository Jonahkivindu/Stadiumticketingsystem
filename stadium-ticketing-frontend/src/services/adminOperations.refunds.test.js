import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api.js", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

import { api } from "./api.js";
import { refunds } from "./adminOperations.js";

afterEach(() => vi.clearAllMocks());

describe("admin refund API wrappers", () => {
  it("uses the refund list and review read endpoints", () => {
    const config = { signal: new AbortController().signal };

    refunds.list(config);
    refunds.review("refund/501", config);

    expect(api.get).toHaveBeenNthCalledWith(1, "/admin/refunds", config);
    expect(api.get).toHaveBeenNthCalledWith(2, "/admin/refunds/refund%2F501/review", config);
  });

  it("uses the existing approve and rejection operations with the expected payload", () => {
    refunds.approve(501);
    refunds.reject(501, "Insufficient evidence");

    expect(api.post).toHaveBeenNthCalledWith(1, "/admin/refunds/501/approve");
    expect(api.post).toHaveBeenNthCalledWith(2, "/admin/refunds/501/reject", {
      reason: "Insufficient evidence",
    });
  });

  it("uses the existing manual-resolution operation with the supported request shape", () => {
    const request = {
      resolution: "CONFIRMED_COMPLETED",
      note: "Verified",
      evidenceReference: "CASE-17",
      providerTransactionId: "MPESA-17",
    };

    refunds.resolve(501, request);

    expect(api.post).toHaveBeenCalledWith("/admin/refunds/501/manual-resolution", request);
  });

  it("uses customer-scoped refund tracking and support request operations", () => {
    const config = { signal: new AbortController().signal };
    const reason = "Customer reports an unused ticket";

    refunds.forCustomer("customer/41", config);
    refunds.requestForCustomer("customer/41", "payment/209", reason);

    expect(api.get).toHaveBeenCalledWith("/admin/customers/customer%2F41/refunds", config);
    expect(api.post).toHaveBeenCalledWith(
      "/admin/customers/customer%2F41/payments/payment%2F209/refund-requests",
      { reason },
    );
  });

  it("preserves API errors for the page to report", async () => {
    const apiError = new Error("Refund service rejected the request");
    api.post.mockRejectedValue(apiError);

    await expect(refunds.approve(501)).rejects.toBe(apiError);
  });
});
