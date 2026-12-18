import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api.js", () => ({
  api: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

import { api } from "./api.js";
import { customers } from "./adminOperations.js";

afterEach(() => vi.clearAllMocks());

describe("admin customer services", () => {
  it("uses the existing customer search endpoint and passes the query", () => {
    const config = { signal: new AbortController().signal };

    customers.search("amina@example.test", config);

    expect(api.get).toHaveBeenCalledWith("/admin/customers", {
      ...config,
      params: { q: "amina@example.test" },
    });
  });

  it("uses the existing customer status endpoint and status payload", () => {
    customers.updateStatus("customer/41", "SUSPENDED");

    expect(api.patch).toHaveBeenCalledWith(
      "/admin/customers/customer%2F41/status",
      { status: "SUSPENDED" },
    );
  });
});
