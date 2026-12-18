import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api.js", () => ({
  api: { get: vi.fn() },
}));

import { api } from "./api.js";
import { payments } from "./adminOperations.js";

afterEach(() => vi.clearAllMocks());

describe("admin payments read services", () => {
  it("uses the existing payment-list endpoint and forwards request options", () => {
    const config = { signal: new AbortController().signal };

    payments.list(config);

    expect(api.get).toHaveBeenCalledWith("/admin/payments", config);
  });

  it("uses the existing unresolved-payments read endpoint", () => {
    const config = { signal: new AbortController().signal };

    payments.unresolved(config);

    expect(api.get).toHaveBeenCalledWith("/admin/payments/unresolved", config);
  });
});
